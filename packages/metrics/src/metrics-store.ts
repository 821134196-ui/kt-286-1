import {
  MetricAggregation,
  WindowType,
  IMetricsStore,
} from '@risk-engine/common';
import {
  IWindowManager,
  MetricsStoreConfig,
  StoreMetricsRecord,
} from './types';
import {
  InMemoryWindowManager,
  createInMemoryWindowManager,
} from './window-manager';
import {
  AggregationRegistry,
  createDefaultAggregationRegistry,
} from './aggregator';

export class MetricsStore implements IMetricsStore {
  private windowManager: IWindowManager;
  private aggregationRegistry: AggregationRegistry;
  private config: MetricsStoreConfig;
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    windowManager?: IWindowManager,
    aggregationRegistry?: AggregationRegistry,
    config: MetricsStoreConfig = {}
  ) {
    this.config = {
      maxRetentionMs: 24 * 60 * 60 * 1000,
      bucketSizeMs: 1000,
      enableAutoCleanup: true,
      cleanupIntervalMs: 5 * 60 * 1000,
      ...config,
    };

    this.windowManager =
      windowManager || createInMemoryWindowManager(this.config);
    this.aggregationRegistry =
      aggregationRegistry || createDefaultAggregationRegistry();

    if (this.config.enableAutoCleanup) {
      this.startAutoCleanup();
    }
  }

  async record(record: StoreMetricsRecord): Promise<void> {
    const timestamp = record.timestamp || Date.now();
    this.windowManager.record(
      record.key,
      record.value,
      timestamp,
      record.groupBy
    );
  }

  async aggregate(
    metricKey: string,
    aggregation: MetricAggregation,
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType,
    groupBy?: Record<string, string>,
    _valueField?: string
  ): Promise<number> {
    const buckets = this.windowManager.getBuckets(
      metricKey,
      windowSize,
      windowUnit,
      windowType,
      groupBy
    );
    return this.aggregationRegistry.aggregate(aggregation, buckets);
  }

  getWindowRange(
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType
  ): { start: number; end: number } {
    return this.windowManager.getWindowRange(
      windowSize,
      windowUnit,
      windowType
    );
  }

  recordSync(
    metricKey: string,
    value: number,
    groupBy?: Record<string, string>
  ): void {
    this.windowManager.record(metricKey, value, Date.now(), groupBy);
  }

  aggregateSync(
    metricKey: string,
    aggregation: MetricAggregation,
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType,
    groupBy?: Record<string, string>
  ): number {
    const buckets = this.windowManager.getBuckets(
      metricKey,
      windowSize,
      windowUnit,
      windowType,
      groupBy
    );
    return this.aggregationRegistry.aggregate(aggregation, buckets);
  }

  async increment(
    metricKey: string,
    groupBy?: Record<string, string>,
    amount: number = 1
  ): Promise<void> {
    await this.record({
      key: metricKey,
      value: amount,
      groupBy,
    });
  }

  async sum(
    metricKey: string,
    value: number,
    groupBy?: Record<string, string>
  ): Promise<void> {
    await this.record({
      key: metricKey,
      value,
      groupBy,
    });
  }

  private startAutoCleanup(): void {
    const interval = this.config.cleanupIntervalMs || 5 * 60 * 1000;
    this.cleanupTimer = setInterval(() => {
      try {
        const removed = this.windowManager.clearOld(Date.now());
        if (removed > 0) {
          console.log(`[MetricsStore] Cleaned up ${removed} old buckets`);
        }
      } catch (e) {
        console.error('[MetricsStore] Cleanup error:', e);
      }
    }, interval);
  }

  stop(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = undefined;
    }
  }
}

export function createMetricsStore(
  windowManager?: IWindowManager,
  aggregationRegistry?: AggregationRegistry,
  config?: MetricsStoreConfig
): MetricsStore {
  return new MetricsStore(windowManager, aggregationRegistry, config);
}
