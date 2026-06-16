import { HitDetail, RuleConditionType, Operator } from '@risk-engine/common';
import { IExplanationGenerator, RuleExplanation } from './types';

export class ExplanationGenerator implements IExplanationGenerator {
  private operatorDescriptions: Record<string, string> = {
    [Operator.EQ]: '等于',
    [Operator.NEQ]: '不等于',
    [Operator.GT]: '大于',
    [Operator.GTE]: '大于等于',
    [Operator.LT]: '小于',
    [Operator.LTE]: '小于等于',
    [Operator.IN]: '在列表中',
    [Operator.NOT_IN]: '不在列表中',
    [Operator.CONTAINS]: '包含',
    [Operator.NOT_CONTAINS]: '不包含',
    [Operator.REGEX]: '匹配正则',
    [Operator.IS_NULL]: '为空',
    [Operator.IS_NOT_NULL]: '不为空',
  };

  generate(hitRules: HitDetail[]): RuleExplanation[] {
    return hitRules.map(hit => this.explainHit(hit));
  }

  summarize(explanations: RuleExplanation[]): string {
    if (explanations.length === 0) {
      return '未命中任何规则，操作被放行';
    }

    const byType: Record<string, number> = {};
    for (const exp of explanations) {
      byType[exp.conditionType] = (byType[exp.conditionType] || 0) + 1;
    }

    const typeDescriptions: Record<string, string> = {
      FIELD: '字段规则',
      LIST: '名单规则',
      METRIC: '指标规则',
      LOGIC: '组合规则',
    };

    const parts = Object.entries(byType).map(
      ([type, count]) => `${typeDescriptions[type] || type} x${count}`
    );

    return `共命中 ${explanations.length} 条规则: ${parts.join(', ')}`;
  }

  private explainHit(hit: HitDetail): RuleExplanation {
    let description = '';
    const evidence: RuleExplanation['evidence'] = {
      actualValue: hit.actualValue,
      expectedValue: hit.expectedValue,
      operator: hit.operator,
      metricValue: hit.metricValue,
      listType: hit.listType,
      matchedValue: hit.matchedValue,
    };

    switch (hit.conditionType) {
      case RuleConditionType.FIELD:
        description = this.explainFieldHit(hit);
        break;
      case RuleConditionType.LIST:
        description = this.explainListHit(hit);
        break;
      case RuleConditionType.METRIC:
        description = this.explainMetricHit(hit);
        break;
      case RuleConditionType.LOGIC:
        description = this.explainLogicHit(hit);
        break;
      default:
        description = `命中规则 ${hit.ruleName}`;
    }

    return {
      ruleId: hit.ruleId,
      ruleName: hit.ruleName,
      conditionType: hit.conditionType,
      description,
      evidence,
    };
  }

  private explainFieldHit(hit: HitDetail): string {
    const opDesc = this.operatorDescriptions[hit.operator as string] || hit.operator;
    return `字段值 ${JSON.stringify(hit.actualValue)} ${opDesc} ${JSON.stringify(hit.expectedValue)}`;
  }

  private explainListHit(hit: HitDetail): string {
    const listTypeNames: Record<string, string> = {
      BLACK: '黑名单',
      WHITE: '白名单',
      GRAY: '灰名单',
    };
    const listName = listTypeNames[hit.listType as string] || hit.listType;
    return `值 ${hit.matchedValue || hit.actualValue} 命中 ${listName}`;
  }

  private explainMetricHit(hit: HitDetail): string {
    const opDesc = this.operatorDescriptions[hit.operator as string] || hit.operator;
    return `指标值 ${hit.metricValue} ${opDesc} 阈值 ${hit.expectedValue}`;
  }

  private explainLogicHit(hit: HitDetail): string {
    return `命中组合规则条件 (${hit.expectedValue})`;
  }
}

export function createExplanationGenerator(): ExplanationGenerator {
  return new ExplanationGenerator();
}
