export enum DecisionAction {
  ALLOW = 'ALLOW',
  BLOCK = 'BLOCK',
  CAPTCHA = 'CAPTCHA',
  MANUAL_REVIEW = 'MANUAL_REVIEW',
}

export enum ListType {
  BLACK = 'BLACK',
  WHITE = 'WHITE',
  GRAY = 'GRAY',
}

export enum ListDimension {
  PHONE = 'PHONE',
  DEVICE = 'DEVICE',
  IP = 'IP',
  ACCOUNT = 'ACCOUNT',
}

export enum MetricAggregation {
  COUNT = 'COUNT',
  SUM = 'SUM',
  DISTINCT_COUNT = 'DISTINCT_COUNT',
  MAX = 'MAX',
  MIN = 'MIN',
  AVG = 'AVG',
}

export enum WindowType {
  SLIDING = 'SLIDING',
  TUMBLING = 'TUMBLING',
}

export enum Operator {
  EQ = 'EQ',
  NEQ = 'NEQ',
  GT = 'GT',
  GTE = 'GTE',
  LT = 'LT',
  LTE = 'LTE',
  IN = 'IN',
  NOT_IN = 'NOT_IN',
  CONTAINS = 'CONTAINS',
  NOT_CONTAINS = 'NOT_CONTAINS',
  REGEX = 'REGEX',
  IS_NULL = 'IS_NULL',
  IS_NOT_NULL = 'IS_NOT_NULL',
}

export enum LogicOperator {
  AND = 'AND',
  OR = 'OR',
  NOT = 'NOT',
}

export enum RuleConditionType {
  FIELD = 'FIELD',
  LIST = 'LIST',
  METRIC = 'METRIC',
  LOGIC = 'LOGIC',
}
