import { WindowType } from '@risk-engine/common';
import { WindowBucket, IWindowManager, MetricsStoreConfig } from './types';

export class InMemoryWindowManager implements IWindowManager {
  private buckets: Map<string, WindowBucket[]> = new Map();
  private bucketSizeMs: number;
  private maxRetentionMs: number;

  constructor(config: MetricsStoreConfig = {}) {
    this.bucketSizeMs = config.bucketSizeMs || 1000;
    this.maxRetentionMs = config.maxRetentionMs || 24 * 60 * 60 * 1000;
  }

  private getKey(
    metricKey: string,
    groupBy?: Record<string, string>
  ): string {
    if (!groupBy || Object.keys(groupBy).length === 0) {
      return metricKey;
    }
    const groupStr = Object.entries(groupBy)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('|');
    return `${metricKey}:${groupStr}`;
  }

  private getBucketStart(timestamp: number): number {
    return Math.floor(timestamp / this.bucketSizeMs) * this.bucketSizeMs;
  }

  private createEmptyBucket(start: number): WindowBucket {
    return {
      start,
      end: start + this.bucketSizeMs,
      values: [],
      distinctValues: new Set(),
      count: 0,
      sum: 0,
      max: -Infinity,
      min: Infinity,
    };
  }

  private getOrCreateBucket(
    key: string,
    timestamp: number
  ): WindowBucket {
    const start = this.getBucketStart(timestamp);
    let bucketList = this.buckets.get(key);

    if (!bucketList) {
      bucketList = [];
      this.buckets.set(key, bucketList);
    }

    let bucket = bucketList.find(b => b.start === start);
    if (!bucket) {
      bucket = this.createEmptyBucket(start);
      bucketList.push(bucket);
      bucketList.sort((a, b) => a.start - b.start);
    }

    return bucket;
  }

  record(
    metricKey: string,
    value: number,
    timestamp: number,
    groupBy?: Record<string, string>,
    valueField?: string
  ): void {
    const key = this.getKey(metricKey, groupBy);
    const bucket = this.getOrCreateBucket(key, timestamp);

    bucket.values.push(value);
    bucket.count++;
    bucket.sum += value;
    bucket.max = Math.max(bucket.max, value);
    bucket.min = Math.min(bucket.min, value);
    if (valueField) {
      bucket.distinctValues.add(`${valueField}:${value}`);
    } else {
      bucket.distinctValues.add(String(value));
    }
  }

  getBuckets(
    metricKey: string,
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType,
    groupBy?: Record<string, string>
  ): WindowBucket[] {
    const { start, end } = this.getWindowRange(windowSize, windowUnit, windowType);
    const key = this.getKey(metricKey, groupBy);
    const bucketList = this.buckets.get(key) || [];

    return bucketList.filter(b => b.start >= start && b.start < end);
  }

  getWindowRange(
    windowSize: number,
    windowUnit: 'SECOND' | 'MINUTE' | 'HOUR' | 'DAY',
    windowType: WindowType
  ): { start: number; end: number } {
    const unitMultipliers: Record<string, number> = {
      SECOND: 1000,
      MINUTE: 60 * 1000,
      HOUR: 60 * 60 * 1000,
      DAY: 24 * 60 * 60 * 1000,
    };

    const windowMs = windowSize * unitMultipliers[windowUnit];
    const now = Date.now();

    if (windowType === WindowType.TUMBLING) {
      const windowStart = Math.floor(now / windowMs) * windowMs;
      return { start: windowStart, end: windowStart + windowMs };
    }

    return { start: now - windowMs, end: now };
  }

  clearOld(before: number): number {
    let removed = 0;
    for (const [key, buckets] of this.buckets) {
      const filtered = buckets.filter(b => b.start >= before - this.maxRetentionMs);
      removed += buckets.length - filtered.length;
      if (filtered.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, filtered);
      }
    }
    return removed;
  }

  getAllKeys(): string[] {
    return Array.from(this.buckets.keys());
  }

  getBucketSizeMs(): number {
    return this.bucketSizeMs;
  }
}

export function createInMemoryWindowManager(
  config?: MetricsStoreConfig
): InMemoryWindowManager {
  return new InMemoryWindowManager(config);
}
