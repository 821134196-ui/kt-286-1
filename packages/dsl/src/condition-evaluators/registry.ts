import { EventContext, HitDetail, RuleCondition } from '@risk-engine/common';
import { ConditionEvaluator, ConditionEvaluatorDeps } from '../types';
import { OperatorRegistry } from '../operators';
import { FieldConditionEvaluator } from './field';
import { ListConditionEvaluator } from './list';
import { MetricConditionEvaluator } from './metric';
import { LogicConditionEvaluator } from './logic';

export class ConditionEvaluatorRegistry {
  private evaluators: ConditionEvaluator[] = [];

  register(evaluator: ConditionEvaluator): void {
    this.evaluators.push(evaluator);
  }

  getEvaluator(condition: RuleCondition): ConditionEvaluator {
    const evaluator = this.evaluators.find(e => e.canEvaluate(condition));
    if (!evaluator) {
      throw new Error(`No evaluator found for condition type: ${condition.type}`);
    }
    return evaluator;
  }

  async evaluate(
    condition: RuleCondition,
    context: EventContext,
    deps: Omit<ConditionEvaluatorDeps, 'nestedEvaluator'>
  ): Promise<{
    hit: boolean;
    detail: Omit<HitDetail, 'ruleId' | 'ruleName'>;
  }> {
    const evaluator = this.getEvaluator(condition);
    const fullDeps: ConditionEvaluatorDeps = {
      ...deps,
      nestedEvaluator: {
        evaluate: (subCondition: RuleCondition, subContext: EventContext) =>
          this.evaluate(subCondition, subContext, deps),
      },
    };
    return evaluator.evaluate(condition, context, fullDeps);
  }
}

export function createDefaultEvaluatorRegistry(
  operatorRegistry: OperatorRegistry
): ConditionEvaluatorRegistry {
  const registry = new ConditionEvaluatorRegistry();
  registry.register(new FieldConditionEvaluator(operatorRegistry));
  registry.register(new ListConditionEvaluator());
  registry.register(new MetricConditionEvaluator(operatorRegistry));
  registry.register(new LogicConditionEvaluator());
  return registry;
}
