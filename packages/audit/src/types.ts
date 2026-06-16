import { DecisionLog, DecisionAction, HitDetail } from '@risk-engine/common';

export interface IAuditStore {
  save(log: DecisionLog): Promise<void>;
  findById(id: string): Promise<DecisionLog | null>;
  query(
    filters: Partial<{
      eventId: string;
      decisionId: string;
      eventType: string;
      action: DecisionAction;
      startTime: number;
      endTime: number;
      userId: string;
      ruleId: string;
    }>
  ): Promise<DecisionLog[]>;
  count(filters: Parameters<IAuditStore['query']>[0]): Promise<number>;
}

export interface RuleExplanation {
  ruleId: string;
  ruleName: string;
  conditionType: string;
  description: string;
  evidence: {
    field?: string;
    actualValue: unknown;
    expectedValue?: unknown;
    operator?: string;
    metricValue?: number;
    listType?: string;
    matchedValue?: string;
  };
  severity?: number;
}

export interface DecisionExplanation {
  decisionId: string;
  eventId: string;
  action: string;
  totalScore?: number;
  timestamp: number;
  explanations: RuleExplanation[];
  executionTimeMs: number;
  summary: string;
}

export type AuditQueryFilters = Parameters<IAuditStore['query']>[0];

export interface IExplanationGenerator {
  generate(hitRules: HitDetail[]): RuleExplanation[];
  summarize(explanations: RuleExplanation[]): string;
}
