import {
  EventContext,
  HitDetail,
  RuleCondition,
  RuleConditionType,
} from '@risk-engine/common';
import { ConditionEvaluator, ConditionEvaluatorDeps } from '../types';
import { OperatorRegistry } from '../operators';

export class MetricConditionEvaluator implements ConditionEvaluator {
  constructor(private operatorRegistry: OperatorRegistry) {}

  canEvaluate(condition: RuleCondition): boolean {
    return condition.type === RuleConditionType.METRIC;
  }

  async evaluate(
    condition: RuleCondition,
    context: EventContext,
    deps: ConditionEvaluatorDeps
  ): Promise<{ hit: boolean; detail: Omit<HitDetail, 'ruleId' | 'ruleName'> }> {
    if (condition.type !== RuleConditionType.METRIC) {
      throw new Error('Invalid condition type for MetricConditionEvaluator');
    }

    if (!deps.metricsStore) {
      throw new Error('MetricsStore is required for metric conditions');
    }

    const groupBy = condition.groupBy?.reduce((acc, field) => {
      const value = deps.getFieldValue(context, field);
      if (value !== undefined && value !== null) {
        acc[field] = String(value);
      }
      return acc;
    }, {} as Record<string, string>);

    const metricValue = await deps.metricsStore.aggregate(
      condition.metricKey,
      condition.aggregation,
      condition.windowSize,
      condition.windowUnit,
      condition.windowType,
      groupBy,
      condition.valueField
    );

    if (deps.metricsStore.record) {
      const value = condition.valueField
        ? (deps.getFieldValue(context, condition.valueField) as number)
        : 1;
      await deps.metricsStore.record({
        key: condition.metricKey,
        value,
        groupBy,
      });
    }

    const hit = this.operatorRegistry.evaluate(
      condition.operator,
      metricValue,
      condition.threshold
    );

    return {
      hit,
      detail: {
        conditionType: RuleConditionType.METRIC,
        actualValue: metricValue,
        expectedValue: condition.threshold,
        operator: condition.operator,
        metricValue,
      },
    };
  }
}
