import * as crypto from 'crypto';
import {
  EventContext,
  DecisionResult,
  DecisionAction,
  RuleSet,
  HitDetail,
} from '@risk-engine/common';
import { DSLEvaluator } from '@risk-engine/dsl';
import { IScorecardService } from '@risk-engine/scorecard';
import {
  DecisionFlowConfig,
  DecisionFlowContext,
  RuleExecutionResult,
  ExecutionHook,
} from './types';
import { RuleSetManager, createRuleSetManager } from './rule-set-manager';

export class DecisionFlow {
  private config: DecisionFlowConfig;
  private hooks: ExecutionHook[] = [];
  public ruleSetManager: RuleSetManager;

  constructor(
    ruleSetManager?: RuleSetManager,
    config: DecisionFlowConfig = {}
  ) {
    this.ruleSetManager = ruleSetManager || createRuleSetManager();
    this.config = {
      enableShortCircuitByDefault: true,
      defaultAction: DecisionAction.ALLOW,
      maxExecutionTimeMs: 5000,
      ...config,
    };
  }

  addHook(hook: ExecutionHook): void {
    this.hooks.push(hook);
  }

  removeHook(hook: ExecutionHook): void {
    const index = this.hooks.indexOf(hook);
    if (index > -1) {
      this.hooks.splice(index, 1);
    }
  }

  async execute(
    event: EventContext,
    ruleSetId: string,
    evaluator: DSLEvaluator,
    scorecardService?: IScorecardService,
    version?: number
  ): Promise<DecisionResult> {
    const ruleSet = this.ruleSetManager.get(ruleSetId, version);
    if (!ruleSet) {
      throw new Error(
        `RuleSet ${ruleSetId}${version ? ` v${version}` : ''} not found`
      );
    }

    const ctx: DecisionFlowContext = {
      event,
      ruleSet,
      evaluator,
      scorecardService,
      startTime: Date.now(),
      executionResults: [],
      hitRules: [],
      totalScore: 0,
      ruleScores: new Map(),
    };

    await this.runHooks('beforeEvaluate', ctx);

    const sortedRules = [...ruleSet.rules]
      .filter(r => r.enabled)
      .sort((a, b) => b.priority - a.priority);

    const shortCircuit =
      ruleSet.shortCircuit !== undefined
        ? ruleSet.shortCircuit
        : this.config.enableShortCircuitByDefault;

    for (const rule of sortedRules) {
      if (this.isTimeout(ctx)) {
        break;
      }

      const result = await this.evaluateRule(ctx, rule);
      ctx.executionResults.push(result);

      await this.runHooks('afterEvaluate', ctx, result);

      if (result.hit && result.detail) {
        ctx.hitRules.push(result.detail);
        ctx.ruleScores.set(rule.id, rule.score || 0);

        if (shortCircuit && this.shouldShortCircuit(rule.action)) {
          break;
        }
      }
    }

    if (ctx.hitRules.length > 0) {
      for (const result of ctx.executionResults) {
        if (result.hit) {
          ctx.totalScore += result.score;
        }
      }
    }

    await this.runHooks('beforeDecision', ctx);

    const finalAction = await this.determineAction(ctx);
    const result: DecisionResult = {
      decisionId: crypto.randomUUID(),
      eventId: event.eventId,
      action: finalAction,
      ruleSetId,
      ruleSetVersion: ruleSet.version,
      score: ctx.scoreResult?.totalScore ?? ctx.totalScore,
      hitRules: ctx.hitRules,
      executionTimeMs: Date.now() - ctx.startTime,
      timestamp: Date.now(),
    };

    await this.runHooks('afterDecision', ctx, result);

    return result;
  }

  private async evaluateRule(
    ctx: DecisionFlowContext,
    rule: typeof ctx.ruleSet.rules[0]
  ): Promise<RuleExecutionResult> {
    const startTime = Date.now();
    try {
      const result = await ctx.evaluator.evaluateRule(rule, ctx.event);
      return {
        rule,
        hit: result.hit,
        detail: result.detail,
        score: result.score,
        executionTimeMs: Date.now() - startTime,
      };
    } catch (error) {
      console.error(`Error evaluating rule ${rule.id}:`, error);
      return {
        rule,
        hit: false,
        detail: null,
        score: 0,
        executionTimeMs: Date.now() - startTime,
      };
    }
  }

  private shouldShortCircuit(action: DecisionAction): boolean {
    return (
      action === DecisionAction.BLOCK ||
      action === DecisionAction.MANUAL_REVIEW ||
      action === DecisionAction.CAPTCHA
    );
  }

  private async determineAction(
    ctx: DecisionFlowContext
  ): Promise<DecisionAction> {
    if (ctx.hitRules.length === 0) {
      return ctx.ruleSet.defaultAction || this.config.defaultAction || DecisionAction.ALLOW;
    }

    if (ctx.ruleSet.scorecard && ctx.scorecardService) {
      const scoreResult = ctx.scorecardService.evaluate(ctx.ruleSet.scorecard, {
        hitRules: ctx.hitRules,
        ruleScores: ctx.ruleScores,
      });
      ctx.scoreResult = scoreResult;
      return scoreResult.action;
    }

    const hitActions = ctx.hitRules
      .map(hit => {
        const rule = ctx.ruleSet.rules.find(r => r.id === hit.ruleId);
        return rule?.action;
      })
      .filter(Boolean) as DecisionAction[];

    const actionPriority: DecisionAction[] = [
      DecisionAction.BLOCK,
      DecisionAction.MANUAL_REVIEW,
      DecisionAction.CAPTCHA,
      DecisionAction.ALLOW,
    ];

    for (const action of actionPriority) {
      if (hitActions.includes(action)) {
        return action;
      }
    }

    return this.config.defaultAction || DecisionAction.ALLOW;
  }

  private isTimeout(ctx: DecisionFlowContext): boolean {
    const maxTime = this.config.maxExecutionTimeMs || 5000;
    return Date.now() - ctx.startTime > maxTime;
  }

  private async runHooks(
    hookName: keyof ExecutionHook,
    ctx: DecisionFlowContext,
    ...args: unknown[]
  ): Promise<void> {
    for (const hook of this.hooks) {
      const fn = hook[hookName];
      if (typeof fn === 'function') {
        try {
          await (fn as (...args: unknown[]) => void | Promise<void>)(ctx, ...args);
        } catch (error) {
          console.error(`Hook ${hookName} execution error:`, error);
        }
      }
    }
  }
}

export function createDecisionFlow(
  ruleSetManager?: RuleSetManager,
  config?: DecisionFlowConfig
): DecisionFlow {
  return new DecisionFlow(ruleSetManager, config);
}
