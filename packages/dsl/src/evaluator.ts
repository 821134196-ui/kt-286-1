import {
  EventContext,
  HitDetail,
  RuleCondition,
  Rule,
} from '@risk-engine/common';
import { ConditionEvaluatorDeps } from './types';
import { ConditionEvaluatorRegistry } from './condition-evaluators/registry';
import { OperatorRegistry, createDefaultOperatorRegistry } from './operators';
import { createDefaultEvaluatorRegistry } from './condition-evaluators/registry';

export class DSLEvaluator {
  constructor(
    private evaluatorRegistry: ConditionEvaluatorRegistry,
    private deps: Omit<ConditionEvaluatorDeps, 'nestedEvaluator'>
  ) {}

  async evaluateCondition(
    condition: RuleCondition,
    context: EventContext
  ): Promise<{
    hit: boolean;
    detail: Omit<HitDetail, 'ruleId' | 'ruleName'>;
  }> {
    return this.evaluatorRegistry.evaluate(condition, context, this.deps);
  }

  async evaluateRule(
    rule: Rule,
    context: EventContext
  ): Promise<{
    hit: boolean;
    detail: HitDetail | null;
    score: number;
  }> {
    if (!rule.enabled) {
      return { hit: false, detail: null, score: 0 };
    }

    const startTime = performance.now();
    const result = await this.evaluateCondition(rule.condition, context);
    const executionTime = performance.now() - startTime;

    if (result.hit) {
      return {
        hit: true,
        detail: {
          ...result.detail,
          ruleId: rule.id,
          ruleName: rule.name,
        },
        score: rule.score || 0,
      };
    }

    return { hit: false, detail: null, score: 0 };
  }

  updateDeps(deps: Partial<Omit<ConditionEvaluatorDeps, 'nestedEvaluator'>>): void {
    this.deps = { ...this.deps, ...deps };
  }
}

export function createDSLEvaluator(
  deps: Omit<ConditionEvaluatorDeps, 'nestedEvaluator'>,
  operatorRegistry?: OperatorRegistry,
  evaluatorRegistry?: ConditionEvaluatorRegistry
): DSLEvaluator {
  const operators = operatorRegistry || createDefaultOperatorRegistry();
  const evaluators =
    evaluatorRegistry || createDefaultEvaluatorRegistry(operators);
  return new DSLEvaluator(evaluators, deps);
}
