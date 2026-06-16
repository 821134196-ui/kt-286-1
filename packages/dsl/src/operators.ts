import { Operator } from '@risk-engine/common';
import { OperatorHandler } from './types';

export class OperatorRegistry {
  private handlers: Map<string, OperatorHandler> = new Map();

  register(handler: OperatorHandler): void {
    this.handlers.set(handler.constructor.name, handler);
  }

  evaluate(operator: string, actual: unknown, expected: unknown): boolean {
    for (const handler of this.handlers.values()) {
      if (handler.canHandle(operator)) {
        return handler.handle(actual, expected, operator);
      }
    }
    throw new Error(`No handler found for operator: ${operator}`);
  }
}

class ComparisonOperators implements OperatorHandler {
  private supportedOps = new Set([
    Operator.EQ,
    Operator.NEQ,
    Operator.GT,
    Operator.GTE,
    Operator.LT,
    Operator.LTE,
  ]);

  canHandle(operator: string): boolean {
    return this.supportedOps.has(operator as Operator);
  }

  handle(actual: unknown, expected: unknown, operator: string): boolean {
    const a = actual as number | string | null;
    const e = expected as number | string | null;

    if (a === null || a === undefined || e === null || e === undefined) {
      return operator === Operator.NEQ ? a !== e : a === e;
    }

    switch (operator) {
      case Operator.EQ:
        return a === e;
      case Operator.NEQ:
        return a !== e;
      case Operator.GT:
        return Number(a) > Number(e);
      case Operator.GTE:
        return Number(a) >= Number(e);
      case Operator.LT:
        return Number(a) < Number(e);
      case Operator.LTE:
        return Number(a) <= Number(e);
      default:
        return false;
    }
  }
}

class ContainmentOperators implements OperatorHandler {
  private supportedOps = new Set([
    Operator.IN,
    Operator.NOT_IN,
    Operator.CONTAINS,
    Operator.NOT_CONTAINS,
  ]);

  canHandle(operator: string): boolean {
    return this.supportedOps.has(operator as Operator);
  }

  handle(actual: unknown, expected: unknown, operator: string): boolean {
    switch (operator) {
      case Operator.IN:
        return Array.isArray(expected) && expected.includes(actual);
      case Operator.NOT_IN:
        return Array.isArray(expected) && !expected.includes(actual);
      case Operator.CONTAINS:
        return (
          typeof actual === 'string' &&
          typeof expected === 'string' &&
          actual.includes(expected)
        );
      case Operator.NOT_CONTAINS:
        return (
          typeof actual === 'string' &&
          typeof expected === 'string' &&
          !actual.includes(expected)
        );
      default:
        return false;
    }
  }
}

class RegexOperator implements OperatorHandler {
  canHandle(operator: string): boolean {
    return operator === Operator.REGEX;
  }

  handle(actual: unknown, expected: unknown): boolean {
    if (typeof actual !== 'string' || typeof expected !== 'string') {
      return false;
    }
    const regex = new RegExp(expected);
    return regex.test(actual);
  }
}

class NullCheckOperators implements OperatorHandler {
  private supportedOps = new Set([Operator.IS_NULL, Operator.IS_NOT_NULL]);

  canHandle(operator: string): boolean {
    return this.supportedOps.has(operator as Operator);
  }

  handle(actual: unknown, _expected: unknown, operator: string): boolean {
    const isNull = actual === null || actual === undefined;
    return operator === Operator.IS_NULL ? isNull : !isNull;
  }
}

export function createDefaultOperatorRegistry(): OperatorRegistry {
  const registry = new OperatorRegistry();
  registry.register(new ComparisonOperators());
  registry.register(new ContainmentOperators());
  registry.register(new RegexOperator());
  registry.register(new NullCheckOperators());
  return registry;
}
