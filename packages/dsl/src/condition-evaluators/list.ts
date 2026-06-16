import {
  EventContext,
  HitDetail,
  RuleCondition,
  RuleConditionType,
} from '@risk-engine/common';
import { ConditionEvaluator, ConditionEvaluatorDeps } from '../types';

export class ListConditionEvaluator implements ConditionEvaluator {
  canEvaluate(condition: RuleCondition): boolean {
    return condition.type === RuleConditionType.LIST;
  }

  async evaluate(
    condition: RuleCondition,
    context: EventContext,
    deps: ConditionEvaluatorDeps
  ): Promise<{ hit: boolean; detail: Omit<HitDetail, 'ruleId' | 'ruleName'> }> {
    if (condition.type !== RuleConditionType.LIST) {
      throw new Error('Invalid condition type for ListConditionEvaluator');
    }

    if (!deps.listService) {
      throw new Error('ListService is required for list conditions');
    }

    const actualValue = deps.getFieldValue(context, condition.field) as string;
    const matched = actualValue
      ? await deps.listService.checkMatch(
          condition.listType,
          condition.dimension,
          actualValue
        )
      : null;

    return {
      hit: !!matched,
      detail: {
        conditionType: RuleConditionType.LIST,
        actualValue,
        listType: condition.listType,
        matchedValue: matched ? (matched as { value: string }).value : undefined,
      },
    };
  }
}
