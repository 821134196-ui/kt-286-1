import {
  EventContext,
  HitDetail,
  RuleCondition,
  RuleConditionType,
  LogicOperator,
} from '@risk-engine/common';
import { ConditionEvaluator, ConditionEvaluatorDeps } from '../types';

export class LogicConditionEvaluator implements ConditionEvaluator {
  canEvaluate(condition: RuleCondition): boolean {
    return condition.type === RuleConditionType.LOGIC;
  }

  async evaluate(
    condition: RuleCondition,
    context: EventContext,
    deps: ConditionEvaluatorDeps
  ): Promise<{ hit: boolean; detail: Omit<HitDetail, 'ruleId' | 'ruleName'> }> {
    if (condition.type !== RuleConditionType.LOGIC) {
      throw new Error('Invalid condition type for LogicConditionEvaluator');
    }

    if (!deps.nestedEvaluator) {
      throw new Error('Nested evaluator is required for logic conditions');
    }

    const subDetails: Omit<HitDetail, 'ruleId' | 'ruleName'>[] = [];
    let hit = false;

    const op = condition.operator as string;
    switch (op) {
      case LogicOperator.AND:
        hit = true;
        for (const sub of condition.conditions) {
          const result = await deps.nestedEvaluator.evaluate(sub, context);
          subDetails.push(result.detail);
          if (!result.hit) {
            hit = false;
            break;
          }
        }
        break;
      case LogicOperator.OR:
        hit = false;
        for (const sub of condition.conditions) {
          const result = await deps.nestedEvaluator.evaluate(sub, context);
          subDetails.push(result.detail);
          if (result.hit) {
            hit = true;
            break;
          }
        }
        break;
      case LogicOperator.NOT:
        if (condition.conditions.length !== 1) {
          throw new Error('NOT operator requires exactly one sub-condition');
        }
        const notResult = await deps.nestedEvaluator.evaluate(
          condition.conditions[0],
          context
        );
        subDetails.push(notResult.detail);
        hit = !notResult.hit;
        break;
      default:
        throw new Error(`Unknown logic operator: ${op}`);
    }

    return {
      hit,
      detail: {
        conditionType: RuleConditionType.LOGIC,
        actualValue: subDetails,
        expectedValue: condition.operator,
      },
    };
  }
}
