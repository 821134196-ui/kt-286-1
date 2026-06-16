import { MetricAggregation } from '@risk-engine/common';
import { AggregationHandler, WindowBucket } from './types';

export class AggregationRegistry {
  private handlers: Map<string, AggregationHandler> = new Map();

  register(handler: AggregationHandler): void {
    this.handlers.set(handler.constructor.name, handler);
  }

  aggregate(aggregation: string, buckets: WindowBucket[]): number {
    for (const handler of this.handlers.values()) {
      if (handler.canHandle(aggregation)) {
        return handler.aggregate(buckets);
      }
    }
    throw new Error(`No aggregation handler found for: ${aggregation}`);
  }
}

class CountAggregator implements AggregationHandler {
  canHandle(aggregation: string): boolean {
    return aggregation === MetricAggregation.COUNT;
  }

  aggregate(buckets: WindowBucket[]): number {
    return buckets.reduce((sum, b) => sum + b.count, 0);
  }
}

class SumAggregator implements AggregationHandler {
  canHandle(aggregation: string): boolean {
    return aggregation === MetricAggregation.SUM;
  }

  aggregate(buckets: WindowBucket[]): number {
    return buckets.reduce((sum, b) => sum + b.sum, 0);
  }
}

class DistinctCountAggregator implements AggregationHandler {
  canHandle(aggregation: string): boolean {
    return aggregation === MetricAggregation.DISTINCT_COUNT;
  }

  aggregate(buckets: WindowBucket[]): number {
    const allValues = new Set<string>();
    for (const bucket of buckets) {
      for (const val of bucket.distinctValues) {
        allValues.add(val);
      }
    }
    return allValues.size;
  }
}

class MaxAggregator implements AggregationHandler {
  canHandle(aggregation: string): boolean {
    return aggregation === MetricAggregation.MAX;
  }

  aggregate(buckets: WindowBucket[]): number {
    let max = -Infinity;
    for (const bucket of buckets) {
      if (bucket.count > 0 && bucket.max > max) {
        max = bucket.max;
      }
    }
    return max === -Infinity ? 0 : max;
  }
}

class MinAggregator implements AggregationHandler {
  canHandle(aggregation: string): boolean {
    return aggregation === MetricAggregation.MIN;
  }

  aggregate(buckets: WindowBucket[]): number {
    let min = Infinity;
    for (const bucket of buckets) {
      if (bucket.count > 0 && bucket.min < min) {
        min = bucket.min;
      }
    }
    return min === Infinity ? 0 : min;
  }
}

class AvgAggregator implements AggregationHandler {
  canHandle(aggregation: string): boolean {
    return aggregation === MetricAggregation.AVG;
  }

  aggregate(buckets: WindowBucket[]): number {
    let total = 0;
    let count = 0;
    for (const bucket of buckets) {
      total += bucket.sum;
      count += bucket.count;
    }
    return count === 0 ? 0 : total / count;
  }
}

export function createDefaultAggregationRegistry(): AggregationRegistry {
  const registry = new AggregationRegistry();
  registry.register(new CountAggregator());
  registry.register(new SumAggregator());
  registry.register(new DistinctCountAggregator());
  registry.register(new MaxAggregator());
  registry.register(new MinAggregator());
  registry.register(new AvgAggregator());
  return registry;
}
