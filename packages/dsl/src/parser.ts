import {
  Rule,
  RuleSet,
  RuleCondition,
  RuleConditionType,
} from '@risk-engine/common';
import { buildConditionAST, RuleASTNode, ConditionASTNode } from './ast';

export class DSLParser {
  parseRule(rule: Rule): RuleASTNode {
    if (!rule.enabled) {
      throw new Error(`Rule ${rule.id} is disabled and cannot be parsed`);
    }

    return {
      type: 'RULE',
      ruleId: rule.id,
      ruleName: rule.name,
      action: rule.action,
      priority: rule.priority,
      score: rule.score,
      children: [this.parseCondition(rule.condition)],
    };
  }

  parseCondition(condition: RuleCondition): ConditionASTNode {
    this.validateCondition(condition);
    return buildConditionAST(condition);
  }

  parseRuleSet(ruleSet: RuleSet): RuleASTNode[] {
    const sortedRules = [...ruleSet.rules]
      .filter(r => r.enabled)
      .sort((a, b) => b.priority - a.priority);

    return sortedRules.map(rule => this.parseRule(rule));
  }

  private validateCondition(condition: RuleCondition): void {
    switch (condition.type) {
      case RuleConditionType.FIELD:
        if (!condition.field) {
          throw new Error('Field condition must have a field name');
        }
        if (!condition.operator) {
          throw new Error('Field condition must have an operator');
        }
        break;
      case RuleConditionType.LIST:
        if (!condition.listType || !condition.dimension || !condition.field) {
          throw new Error('List condition requires listType, dimension, and field');
        }
        break;
      case RuleConditionType.METRIC:
        if (!condition.metricKey || !condition.aggregation) {
          throw new Error('Metric condition requires metricKey and aggregation');
        }
        if (!condition.windowSize || !condition.windowUnit || !condition.windowType) {
          throw new Error('Metric condition requires window configuration');
        }
        break;
      case RuleConditionType.LOGIC:
        if (!condition.operator || !condition.conditions?.length) {
          throw new Error('Logic condition requires operator and sub-conditions');
        }
        condition.conditions.forEach(sub => this.validateCondition(sub));
        break;
      default:
        throw new Error(`Unknown condition type: ${(condition as RuleCondition).type}`);
    }
  }
}

export function createDSLParser(): DSLParser {
  return new DSLParser();
}
