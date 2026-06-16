import { EventContext, HitDetail, RuleCondition } from '@risk-engine/common';

export interface ConditionEvaluator {
  canEvaluate(condition: RuleCondition): boolean;
  evaluate(
    condition: RuleCondition,
    context: EventContext,
    deps: ConditionEvaluatorDeps
  ): Promise<{
    hit: boolean;
    detail: Omit<HitDetail, 'ruleId' | 'ruleName'>;
  }>;
}

export interface ConditionEvaluatorDeps {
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
  nestedEvaluator?: {
    evaluate: (condition: RuleCondition, context: EventContext) => Promise<{
      hit: boolean;
      detail: Omit<HitDetail, 'ruleId' | 'ruleName'>;
    }>;
  };
  getFieldValue: (context: EventContext, field: string) => unknown;
}

export interface OperatorHandler {
  canHandle(operator: string): boolean;
  handle(actual: unknown, expected: unknown, operator: string): boolean;
}
