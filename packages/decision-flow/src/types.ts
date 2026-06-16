import {
  EventContext,
  DecisionResult,
  RuleSet,
  Rule,
  HitDetail,
  DecisionAction,
} from '@risk-engine/common';
import { DSLEvaluator } from '@risk-engine/dsl';
import { IScorecardService, ScoreResult } from '@risk-engine/scorecard';

export interface DecisionFlowConfig {
  enableShortCircuitByDefault?: boolean;
  defaultAction?: DecisionAction;
  maxExecutionTimeMs?: number;
}

export interface RuleExecutionResult {
  rule: Rule;
  hit: boolean;
  detail: HitDetail | null;
  score: number;
  executionTimeMs: number;
}

export interface DecisionFlowContext {
  event: EventContext;
  ruleSet: RuleSet;
  evaluator: DSLEvaluator;
  scorecardService?: IScorecardService;
  startTime: number;
  executionResults: RuleExecutionResult[];
  hitRules: HitDetail[];
  totalScore: number;
  ruleScores: Map<string, number>;
  scoreResult?: ScoreResult;
}

export interface IRuleSetManager {
  register(ruleSet: RuleSet): void;
  get(id: string, version?: number): RuleSet | null;
  list(): RuleSet[];
  update(ruleSet: RuleSet): RuleSet;
  remove(id: string, version?: number): boolean;
  getLatestVersion(id: string): number | null;
}

export interface ExecutionHook {
  beforeEvaluate?: (ctx: DecisionFlowContext) => void | Promise<void>;
  afterEvaluate?: (
    ctx: DecisionFlowContext,
    result: RuleExecutionResult
  ) => void | Promise<void>;
  beforeDecision?: (ctx: DecisionFlowContext) => void | Promise<void>;
  afterDecision?: (
    ctx: DecisionFlowContext,
    result: DecisionResult
  ) => void | Promise<void>;
}
