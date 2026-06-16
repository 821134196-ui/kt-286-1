import { ASTNode, RuleCondition, RuleConditionType } from '@risk-engine/common';

export enum ASTNodeType {
  RULE = 'RULE',
  CONDITION = 'CONDITION',
  LOGIC = 'LOGIC',
  OPERATOR = 'OPERATOR',
  FIELD = 'FIELD',
  VALUE = 'VALUE',
  LIST_LOOKUP = 'LIST_LOOKUP',
  METRIC_LOOKUP = 'METRIC_LOOKUP',
}

export interface FieldASTNode extends ASTNode {
  type: 'FIELD';
  fieldPath: string;
}

export interface ValueASTNode extends ASTNode {
  type: 'VALUE';
  value: unknown;
}

export interface OperatorASTNode extends ASTNode {
  type: 'OPERATOR';
  operator: string;
  children: [ASTNode, ASTNode];
}

export interface LogicASTNode extends ASTNode {
  type: 'LOGIC';
  operator: string;
  children: ASTNode[];
}

export interface ListLookupASTNode extends ASTNode {
  type: 'LIST_LOOKUP';
  listType: string;
  dimension: string;
  children: [FieldASTNode];
}

export interface MetricLookupASTNode extends ASTNode {
  type: 'METRIC_LOOKUP';
  metricKey: string;
  aggregation: string;
  windowSize: number;
  windowUnit: string;
  windowType: string;
  groupBy?: string[];
  valueField?: string;
  threshold: number;
  compareOperator: string;
}

export interface ConditionASTNode extends ASTNode {
  type: 'CONDITION';
  conditionType: RuleConditionType;
  children: ASTNode[];
}

export interface RuleASTNode extends ASTNode {
  type: 'RULE';
  ruleId: string;
  ruleName: string;
  action: string;
  priority: number;
  score?: number;
  children: [ConditionASTNode];
}

export function buildConditionAST(condition: RuleCondition): ConditionASTNode {
  switch (condition.type) {
    case RuleConditionType.FIELD:
      return {
        type: 'CONDITION',
        conditionType: condition.type,
        children: [
          {
            type: 'OPERATOR',
            operator: condition.operator,
            children: [
              { type: 'FIELD', fieldPath: condition.field } as FieldASTNode,
              { type: 'VALUE', value: condition.value } as ValueASTNode,
            ],
          } as OperatorASTNode,
        ],
      };
    case RuleConditionType.LIST:
      return {
        type: 'CONDITION',
        conditionType: condition.type,
        children: [
          {
            type: 'LIST_LOOKUP',
            listType: condition.listType,
            dimension: condition.dimension,
            children: [{ type: 'FIELD', fieldPath: condition.field } as FieldASTNode],
          } as ListLookupASTNode,
        ],
      };
    case RuleConditionType.METRIC:
      return {
        type: 'CONDITION',
        conditionType: condition.type,
        children: [
          {
            type: 'METRIC_LOOKUP',
            metricKey: condition.metricKey,
            aggregation: condition.aggregation,
            windowSize: condition.windowSize,
            windowUnit: condition.windowUnit,
            windowType: condition.windowType,
            groupBy: condition.groupBy,
            valueField: condition.valueField,
            threshold: condition.threshold,
            compareOperator: condition.operator,
          } as MetricLookupASTNode,
        ],
      };
    case RuleConditionType.LOGIC:
      return {
        type: 'CONDITION',
        conditionType: condition.type,
        children: [
          {
            type: 'LOGIC',
            operator: condition.operator,
            children: condition.conditions.map(buildConditionAST),
          } as LogicASTNode,
        ],
      };
    default:
      throw new Error(`Unknown condition type: ${(condition as RuleCondition).type}`);
  }
}
