import {
  DecisionAction,
  ListType,
  ListDimension,
  MetricAggregation,
  WindowType,
  Operator,
  LogicOperator,
  RuleConditionType,
} from './constants';

export interface EventContext {
  eventId: string;
  eventType: 'REGISTER' | 'LOGIN' | 'ORDER' | 'WITHDRAW' | 'COUPON';
  timestamp: number;
  userId?: string;
  phone?: string;
  deviceId?: string;
  ip?: string;
  amount?: number;
  [key: string]: unknown;
}

export interface FieldCondition {
  type: RuleConditionType.FIELD;
  field: string;
  operator: Operator;
  value: unknown;
}

export interface ListCondition {
  type: RuleConditionType.LIST;
  listType: ListType;
  dimension: ListDimension;
  field: string;
}

export interface MetricCondition {
  type: RuleConditionType.METRIC;
  metricKey: string;
  groupBy?: string[];
  aggregation: MetricAggregation;
  valueField?: string;
  windowSize: number;
  windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY';
  windowType: WindowType;
  operator: Operator;
  threshold: number;
}

export interface LogicCondition {
  type: RuleConditionType.LOGIC;
  operator: LogicOperator;
  conditions: RuleCondition[];
}

export type RuleCondition =
  | FieldCondition
  | ListCondition
  | MetricCondition
  | LogicCondition;

export interface Rule {
  id: string;
  name: string;
  description?: string;
  condition: RuleCondition;
  action: DecisionAction;
  score?: number;
  priority: number;
  enabled: boolean;
}

export interface ScorecardItem {
  ruleId: string;
  weight: number;
}

export interface Scorecard {
  id: string;
  name: string;
  items: ScorecardItem[];
  thresholds: {
    minScore: number;
    maxScore: number;
    action: DecisionAction;
  }[];
}

export interface RuleSet {
  id: string;
  name: string;
  version: number;
  rules: Rule[];
  scorecard?: Scorecard;
  shortCircuit: boolean;
  defaultAction: DecisionAction;
}

export interface HitDetail {
  ruleId: string;
  ruleName: string;
  conditionType: RuleConditionType;
  actualValue: unknown;
  expectedValue?: unknown;
  operator?: Operator;
  metricValue?: number;
  listType?: ListType;
  matchedValue?: string;
}

export interface DecisionResult {
  decisionId: string;
  eventId: string;
  action: DecisionAction;
  ruleSetId: string;
  ruleSetVersion: number;
  score?: number;
  hitRules: HitDetail[];
  executionTimeMs: number;
  timestamp: number;
  isGray?: boolean;
  replayId?: string;
}

export interface ListItem {
  id: string;
  listType: ListType;
  dimension: ListDimension;
  value: string;
  description?: string;
  createdAt: number;
  expiresAt?: number;
  source?: string;
}

export interface MetricRecord {
  key: string;
  timestamp: number;
  value: number;
  groupBy?: Record<string, string>;
}

export interface GrayConfig {
  ruleSetId: string;
  version: number;
  grayRatio: number;
  includeUsers?: string[];
  excludeUsers?: string[];
  hashField?: string;
  enabled: boolean;
}

export interface ReplayResult {
  replayId: string;
  ruleSetId: string;
  ruleSetVersion: number;
  totalEvents: number;
  hitCount: number;
  blockCount: number;
  allowCount: number;
  captchaCount: number;
  manualReviewCount: number;
  falsePositiveRate?: number;
  hitRules: Record<string, number>;
  executionTimeMs: number;
}

export interface DecisionLog {
  id: string;
  decisionId: string;
  eventId: string;
  eventType: string;
  eventContext: EventContext;
  result: DecisionResult;
  timestamp: number;
}

export interface ASTNode {
  type: string;
  value?: unknown;
  children?: ASTNode[];
}

export interface IEvaluator {
  evaluate(condition: RuleCondition, context: EventContext): Promise<{
    hit: boolean;
    detail: Omit<HitDetail, 'ruleId' | 'ruleName'>;
  }>;
}

export interface IListService {
  addItem(item: Omit<ListItem, 'id' | 'createdAt'>): Promise<ListItem>;
  removeItem(id: string): Promise<boolean>;
  checkMatch(
    listType: ListType,
    dimension: ListDimension,
    value: string
  ): Promise<ListItem | null>;
  batchCheck(
    checks: { listType: ListType; dimension: ListDimension; value: string }[]
  ): Promise<(ListItem | null)[]>;
  list(listType?: ListType, dimension?: ListDimension): Promise<ListItem[]>;
}

export interface IMetricsStore {
  record(record: Omit<MetricRecord, 'timestamp'> & { timestamp?: number }): Promise<void>;
  aggregate(
    metricKey: string,
    aggregation: MetricAggregation,
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType,
    groupBy?: Record<string, string>,
    valueField?: string
  ): Promise<number>;
  getWindowRange(
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType
  ): { start: number; end: number };
}

export interface IAuditLogger {
  log(log: DecisionLog): Promise<void>;
  query(
    filters: Partial<{
      eventId: string;
      decisionId: string;
      eventType: string;
      action: DecisionAction;
      startTime: number;
      endTime: number;
    }>
  ): Promise<DecisionLog[]>;
  getDecision(decisionId: string): Promise<DecisionLog | null>;
}
