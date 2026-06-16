import {
  EventContext,
  DecisionResult,
  RuleSet,
  DecisionAction,
} from '@risk-engine/common';
import { ListService } from '@risk-engine/list-service';
import { MetricsStore } from '@risk-engine/metrics';
import { ScorecardService } from '@risk-engine/scorecard';
import { DecisionFlow } from '@risk-engine/decision-flow';
import { GrayManager, ReplayEngine } from '@risk-engine/gray-replay';
import { AuditLogger } from '@risk-engine/audit';

export interface RiskEngineConfig {
  enableAuditLog?: boolean;
  enableGray?: boolean;
  defaultRuleSetId?: string;
}

export interface EngineDependencies {
  listService?: ListService;
  metricsStore?: MetricsStore;
  scorecardService?: ScorecardService;
  decisionFlow?: DecisionFlow;
  grayManager?: GrayManager;
  replayEngine?: ReplayEngine;
  auditLogger?: AuditLogger;
}

export interface DecisionRequest {
  event: EventContext;
  ruleSetId?: string;
  version?: number;
}

export interface DecisionResponse {
  decisionId: string;
  eventId: string;
  action: DecisionAction;
  score?: number;
  hitRules: Array<{
    ruleId: string;
    ruleName: string;
    description: string;
  }>;
  executionTimeMs: number;
  isGray?: boolean;
}

export interface EngineStats {
  totalDecisions: number;
  decisionsByAction: Record<string, number>;
  averageExecutionTimeMs: number;
  p95ExecutionTimeMs: number;
}
