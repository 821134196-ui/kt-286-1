import {
  EventContext,
  DecisionResult,
  RuleSet,
  DecisionAction,
  ListType,
  ListDimension,
  Operator,
  RuleConditionType,
  MetricAggregation,
  WindowType,
  LogicOperator,
} from '@risk-engine/common';
import { createDSLEvaluator, DSLEvaluator } from '@risk-engine/dsl';
import {
  ListService,
  createListService,
} from '@risk-engine/list-service';
import {
  InMemoryMetricsStore,
  createInMemoryMetricsStore,
} from '@risk-engine/metrics';
import {
  ScorecardService,
  createScorecardService,
} from '@risk-engine/scorecard';
import {
  DecisionFlow,
  createDecisionFlow,
} from '@risk-engine/decision-flow';
import {
  GrayManager,
  createGrayManager,
  ReplayEngine,
  createReplayEngine,
} from '@risk-engine/gray-replay';
import {
  AuditLogger,
  createAuditLogger,
  createExplanationGenerator,
  ExplanationGenerator,
} from '@risk-engine/audit';
import {
  RiskEngineConfig,
  EngineDependencies,
  DecisionRequest,
  DecisionResponse,
  EngineStats,
} from './types';

interface ConditionEvaluatorDeps {
  listService?: {
    checkMatch: (listType: string, dimension: string, value: string) => Promise<unknown>;
  };
  metricsStore?: {
    aggregate: (
      metricKey: string,
      aggregation: string,
      windowSize: number,
      windowUnit: string,
      windowType: string,
      groupBy?: Record<string, string>,
      valueField?: string
    ) => Promise<number>;
    record: (record: unknown) => Promise<void>;
  };
  getFieldValue: (context: EventContext, field: string) => unknown;
}

export class RiskEngine {
  private listService: ListService;
  private metricsStore: InMemoryMetricsStore;
  private scorecardService: ScorecardService;
  private decisionFlow: DecisionFlow;
  private grayManager: GrayManager;
  private replayEngine: ReplayEngine;
  private auditLogger: AuditLogger;
  private evaluator: DSLEvaluator;
  private explanationGenerator: ExplanationGenerator;
  private config: RiskEngineConfig;

  private stats = {
    totalDecisions: 0,
    decisionsByAction: {} as Record<string, number>,
    executionTimes: [] as number[],
  };

  constructor(
    deps: EngineDependencies = {},
    config: RiskEngineConfig = {}
  ) {
    this.config = {
      enableAuditLog: true,
      enableGray: true,
      ...config,
    };

    this.listService = deps.listService || createListService();
    this.metricsStore =
      (deps.metricsStore as unknown as InMemoryMetricsStore) ||
      createInMemoryMetricsStore();
    this.scorecardService = deps.scorecardService || createScorecardService();
    this.decisionFlow = deps.decisionFlow || createDecisionFlow();
    this.grayManager = deps.grayManager || createGrayManager();
    this.replayEngine = deps.replayEngine || createReplayEngine();
    this.auditLogger = deps.auditLogger || createAuditLogger();
    this.explanationGenerator = createExplanationGenerator();

    this.evaluator = createDSLEvaluator({
      getFieldValue: this.getFieldValue.bind(this),
      listService: this.listService as unknown as ConditionEvaluatorDeps['listService'],
      metricsStore: this.metricsStore as unknown as ConditionEvaluatorDeps['metricsStore'],
    });

    if (this.config.enableAuditLog) {
      this.setupAuditHook();
    }
  }

  async decide(request: DecisionRequest): Promise<DecisionResponse> {
    const ruleSetId = request.ruleSetId || this.config.defaultRuleSetId;
    if (!ruleSetId) {
      throw new Error('ruleSetId is required');
    }

    let result: DecisionResult;
    let isGray = false;

    if (
      this.config.enableGray &&
      this.grayManager.shouldUseGray(ruleSetId, request.event)
    ) {
      const grayResult = await this.grayManager.executeWithGray(
        request.event,
        ruleSetId,
        this.decisionFlow,
        this.evaluator
      );
      result = grayResult.grayResult || grayResult.productionResult;
      isGray = grayResult.useGray;
    } else {
      result = await this.decisionFlow.execute(
        request.event,
        ruleSetId,
        this.evaluator,
        this.scorecardService,
        request.version
      );
    }

    this.updateStats(result);

    if (this.config.enableAuditLog) {
      await this.auditLogger.logDecision(request.event, result);
    }

    const explanations = this.explanationGenerator.generate(result.hitRules);

    return {
      decisionId: result.decisionId,
      eventId: result.eventId,
      action: result.action,
      score: result.score,
      hitRules: explanations.map(exp => ({
        ruleId: exp.ruleId,
        ruleName: exp.ruleName,
        description: exp.description,
      })),
      executionTimeMs: result.executionTimeMs,
      isGray,
    };
  }

  async addToBlackList(
    dimension: ListDimension,
    value: string,
    options?: { expiresAt?: number; description?: string; source?: string }
  ) {
    return this.listService.addToBlackList(dimension, value, options);
  }

  async addToWhiteList(
    dimension: ListDimension,
    value: string,
    options?: { expiresAt?: number; description?: string; source?: string }
  ) {
    return this.listService.addToWhiteList(dimension, value, options);
  }

  async addToGrayList(
    dimension: ListDimension,
    value: string,
    options?: { expiresAt?: number; description?: string; source?: string }
  ) {
    return this.listService.addToGrayList(dimension, value, options);
  }

  async removeFromList(id: string): Promise<boolean> {
    return this.listService.removeItem(id);
  }

  async checkList(
    listType: ListType,
    dimension: ListDimension,
    value: string
  ) {
    return this.listService.checkMatch(listType, dimension, value);
  }

  registerRuleSet(ruleSet: RuleSet): void {
    this.decisionFlow.ruleSetManager.register(ruleSet);
  }

  getRuleSet(id: string, version?: number): RuleSet | null {
    return this.decisionFlow.ruleSetManager.get(id, version);
  }

  listRuleSets(): RuleSet[] {
    return this.decisionFlow.ruleSetManager.list();
  }

  async getExplanation(decisionId: string) {
    return this.auditLogger.explain(decisionId);
  }

  async queryDecisions(filters: {
    eventId?: string;
    decisionId?: string;
    eventType?: string;
    action?: DecisionAction;
    startTime?: number;
    endTime?: number;
  }) {
    return this.auditLogger.query(filters);
  }

  getStats(): EngineStats {
    const times = [...this.stats.executionTimes].sort((a, b) => a - b);
    const p95Index = Math.floor(times.length * 0.95);

    return {
      totalDecisions: this.stats.totalDecisions,
      decisionsByAction: { ...this.stats.decisionsByAction },
      averageExecutionTimeMs:
        times.length > 0
          ? times.reduce((a, b) => a + b, 0) / times.length
          : 0,
      p95ExecutionTimeMs: times.length > 0 ? times[p95Index] || 0 : 0,
    };
  }

  async replay(
    events: EventContext[],
    ruleSetId: string,
    version: number
  ) {
    const replayEvents = events.map(e => ({ ...e, expectedAction: undefined }));
    return this.replayEngine.replay(
      replayEvents,
      { ruleSetId, version },
      this.decisionFlow,
      this.evaluator
    );
  }

  async compareVersions(
    events: EventContext[],
    ruleSetId: string,
    versionA: number,
    versionB: number
  ) {
    const replayEvents = events.map(e => ({ ...e, expectedAction: undefined }));
    return this.replayEngine.compareVersions(
      replayEvents,
      ruleSetId,
      versionA,
      versionB,
      this.decisionFlow,
      this.evaluator
    );
  }

  configureGray(config: {
    ruleSetId: string;
    version: number;
    grayRatio: number;
    enabled: boolean;
  }): void {
    this.grayManager.registerConfig(config);
  }

  getListService(): ListService {
    return this.listService;
  }

  getMetricsStore(): InMemoryMetricsStore {
    return this.metricsStore;
  }

  getDecisionFlow(): DecisionFlow {
    return this.decisionFlow;
  }

  getEvaluator(): DSLEvaluator {
    return this.evaluator;
  }

  async stop(): Promise<void> {
    this.listService.stop();
    this.metricsStore.stop();
    await this.auditLogger.stop();
  }

  private getFieldValue(context: EventContext, field: string): unknown {
    const parts = field.split('.');
    let value: unknown = context;
    for (const part of parts) {
      if (value === null || value === undefined) return undefined;
      value = (value as Record<string, unknown>)[part];
    }
    return value;
  }

  private updateStats(result: DecisionResult): void {
    this.stats.totalDecisions++;
    this.stats.decisionsByAction[result.action] =
      (this.stats.decisionsByAction[result.action] || 0) + 1;
    this.stats.executionTimes.push(result.executionTimeMs);
    if (this.stats.executionTimes.length > 10000) {
      this.stats.executionTimes = this.stats.executionTimes.slice(-10000);
    }
  }

  private setupAuditHook(): void {
    // 钩子在 decision-flow 中已经通过 auditLogger.logDecision 处理
  }
}

export function createRiskEngine(
  deps?: EngineDependencies,
  config?: RiskEngineConfig
): RiskEngine {
  return new RiskEngine(deps, config);
}

export function createExampleRuleSet(): RuleSet {
  return {
    id: 'login-rules',
    name: '登录风控规则集',
    version: 1,
    shortCircuit: true,
    defaultAction: DecisionAction.ALLOW,
    rules: [
      {
        id: 'rule-1',
        name: 'IP黑名单拦截',
        priority: 100,
        enabled: true,
        action: DecisionAction.BLOCK,
        score: 100,
        condition: {
          type: RuleConditionType.LIST,
          listType: ListType.BLACK,
          dimension: ListDimension.IP,
          field: 'ip',
        },
      },
      {
        id: 'rule-2',
        name: '设备黑名单拦截',
        priority: 95,
        enabled: true,
        action: DecisionAction.BLOCK,
        score: 100,
        condition: {
          type: RuleConditionType.LIST,
          listType: ListType.BLACK,
          dimension: ListDimension.DEVICE,
          field: 'deviceId',
        },
      },
      {
        id: 'rule-3',
        name: '5分钟内登录失败超过5次',
        priority: 90,
        enabled: true,
        action: DecisionAction.CAPTCHA,
        score: 50,
        condition: {
          type: RuleConditionType.METRIC,
          metricKey: 'login_failures',
          aggregation: MetricAggregation.COUNT,
          windowSize: 5,
          windowUnit: 'MINUTE',
          windowType: WindowType.SLIDING,
          groupBy: ['userId'],
          operator: Operator.GT,
          threshold: 5,
        },
      },
      {
        id: 'rule-4',
        name: '异常设备登录',
        priority: 80,
        enabled: true,
        action: DecisionAction.MANUAL_REVIEW,
        score: 30,
        condition: {
          type: RuleConditionType.LOGIC,
          operator: LogicOperator.AND,
          conditions: [
            {
              type: RuleConditionType.FIELD,
              field: 'isNewDevice',
              operator: Operator.EQ,
              value: true,
            },
            {
              type: RuleConditionType.METRIC,
              metricKey: 'unique_devices',
              aggregation: MetricAggregation.DISTINCT_COUNT,
              windowSize: 24,
              windowUnit: 'HOUR',
              windowType: WindowType.SLIDING,
              groupBy: ['userId'],
              operator: Operator.GT,
              threshold: 3,
            },
          ],
        },
      },
      {
        id: 'rule-5',
        name: '白名单用户直接放行',
        priority: 1000,
        enabled: true,
        action: DecisionAction.ALLOW,
        score: 0,
        condition: {
          type: RuleConditionType.LIST,
          listType: ListType.WHITE,
          dimension: ListDimension.ACCOUNT,
          field: 'userId',
        },
      },
    ],
  };
}
