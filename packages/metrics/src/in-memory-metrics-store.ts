import {
  MetricAggregation,
  WindowType,
  IMetricsStore,
} from '@risk-engine/common';
import { MetricsStore, createMetricsStore } from './metrics-store';
import { MetricsStoreConfig, StoreMetricsRecord } from './types';

export class InMemoryMetricsStore implements IMetricsStore {
  private store: MetricsStore;

  constructor(config?: MetricsStoreConfig) {
    this.store = createMetricsStore(undefined, undefined, config);
  }

  async record(record: StoreMetricsRecord): Promise<void> {
    return this.store.record(record);
  }

  async aggregate(
    metricKey: string,
    aggregation: MetricAggregation,
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType,
    groupBy?: Record<string, string>,
    valueField?: string
  ): Promise<number> {
    return this.store.aggregate(
      metricKey,
      aggregation,
      windowSize,
      windowUnit,
      windowType,
      groupBy,
      valueField
    );
  }

  getWindowRange(
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType
  ): { start: number; end: number } {
    return this.store.getWindowRange(windowSize, windowUnit, windowType);
  }

  recordSync(
    metricKey: string,
    value: number,
    groupBy?: Record<string, string>
  ): void {
    this.store.recordSync(metricKey, value, groupBy);
  }

  aggregateSync(
    metricKey: string,
    aggregation: MetricAggregation,
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType,
    groupBy?: Record<string, string>
  ): number {
    return this.store.aggregateSync(
      metricKey,
      aggregation,
      windowSize,
      windowUnit,
      windowType,
      groupBy
    );
  }

  stop(): void {
    this.store.stop();
  }
}

export function createInMemoryMetricsStore(
  config?: MetricsStoreConfig
): InMemoryMetricsStore {
  return new InMemoryMetricsStore(config);
}
