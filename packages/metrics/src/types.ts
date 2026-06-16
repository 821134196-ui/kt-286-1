import {
  MetricRecord,
  MetricAggregation,
  WindowType,
  IMetricsStore,
} from '@risk-engine/common';

export interface WindowBucket {
  start: number;
  end: number;
  values: number[];
  distinctValues: Set<string>;
  count: number;
  sum: number;
  max: number;
  min: number;
}

export interface AggregationHandler {
  canHandle(aggregation: string): boolean;
  aggregate(buckets: WindowBucket[]): number;
}

export interface IWindowManager {
  getBuckets(
    metricKey: string,
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType,
    groupBy?: Record<string, string>
  ): WindowBucket[];

  getWindowRange(
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType
  ): { start: number; end: number };

  record(
    metricKey: string,
    value: number,
    timestamp: number,
    groupBy?: Record<string, string>,
    valueField?: string
  ): void;

  clearOld(before: number): number;
}

export interface MetricsStoreConfig {
  maxRetentionMs?: number;
  bucketSizeMs?: number;
  enableAutoCleanup?: boolean;
  cleanupIntervalMs?: number;
}

export type StoreMetricsRecord = Omit<MetricRecord, 'timestamp'> & {
  timestamp?: number;
};
