import {
  EventContext,
  HitDetail,
  RuleCondition,
  RuleConditionType,
} from '@risk-engine/common';
import { ConditionEvaluator, ConditionEvaluatorDeps } from '../types';
import { OperatorRegistry } from '../operators';

export class FieldConditionEvaluator implements ConditionEvaluator {
  constructor(private operatorRegistry: OperatorRegistry) {}

  canEvaluate(condition: RuleCondition): boolean {
    return condition.type === RuleConditionType.FIELD;
  }

  async evaluate(
    condition: RuleCondition,
    context: EventContext,
    deps: ConditionEvaluatorDeps
  ): Promise<{ hit: boolean; detail: Omit<HitDetail, 'ruleId' | 'ruleName'> }> {
    if (condition.type !== RuleConditionType.FIELD) {
      throw new Error('Invalid condition type for FieldConditionEvaluator');
    }

    const actualValue = deps.getFieldValue(context, condition.field);
    const hit = this.operatorRegistry.evaluate(
      condition.operator,
      actualValue,
      condition.value
    );

    return {
      hit,
      detail: {
        conditionType: RuleConditionType.FIELD,
        actualValue,
        expectedValue: condition.value,
        operator: condition.operator,
      },
    };
  }
}
