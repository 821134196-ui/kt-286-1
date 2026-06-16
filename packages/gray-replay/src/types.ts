import {
  EventContext,
  DecisionResult,
  GrayConfig,
  ReplayResult,
  HitDetail,
} from '@risk-engine/common';
import { DSLEvaluator } from '@risk-engine/dsl';
import { DecisionFlow } from '@risk-engine/decision-flow';

export interface GrayDecisionResult {
  useGray: boolean;
  grayVersion?: number;
  productionVersion: number;
  productionResult: DecisionResult;
  grayResult?: DecisionResult;
}

export interface ReplayEvent extends EventContext {
  expectedAction?: string;
}

export interface ReplayOptions {
  ruleSetId: string;
  version: number;
  parallelism?: number;
  recordHitRules?: boolean;
  compareWithVersion?: number;
}

export interface IGrayManager {
  registerConfig(config: GrayConfig): void;
  getConfig(ruleSetId: string): GrayConfig | null;
  shouldUseGray(ruleSetId: string, event: EventContext): boolean;
  updateConfig(config: GrayConfig): GrayConfig;
  removeConfig(ruleSetId: string): boolean;
}

export interface IReplayEngine {
  replay(
    events: ReplayEvent[],
    options: ReplayOptions,
    decisionFlow: DecisionFlow,
    evaluator: DSLEvaluator
  ): Promise<ReplayResult>;

  compareVersions(
    events: ReplayEvent[],
    ruleSetId: string,
    versionA: number,
    versionB: number,
    decisionFlow: DecisionFlow,
    evaluator: DSLEvaluator
  ): Promise<{
    versionA: ReplayResult;
    versionB: ReplayResult;
    differences: Array<{
      eventId: string;
      actionA: string;
      actionB: string;
      hitRulesA: HitDetail[];
      hitRulesB: HitDetail[];
    }>;
  }>;
}
