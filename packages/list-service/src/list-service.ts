import {
  ListItem,
  ListType,
  ListDimension,
  IListService,
} from '@risk-engine/common';
import { IListStore, ListServiceConfig } from './types';
import { InMemoryListStore, createInMemoryListStore } from './in-memory-list-store';

export class ListService implements IListService {
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    private store: IListStore,
    private config: ListServiceConfig = {}
  ) {
    if (this.config.enableAutoCleanup) {
      this.startAutoCleanup();
    }
  }

  async addItem(item: Omit<ListItem, 'id' | 'createdAt'>): Promise<ListItem> {
    if (!item.listType || !item.dimension || !item.value) {
      throw new Error('listType, dimension, and value are required');
    }
    return this.store.add(item);
  }

  async removeItem(id: string): Promise<boolean> {
    return this.store.remove(id);
  }

  async checkMatch(
    listType: ListType,
    dimension: ListDimension,
    value: string
  ): Promise<ListItem | null> {
    if (!value) return null;
    return this.store.findOne(listType, dimension, value);
  }

  async batchCheck(
    checks: { listType: ListType; dimension: ListDimension; value: string }[]
  ): Promise<(ListItem | null)[]> {
    return this.store.findMany(checks);
  }

  async list(
    listType?: ListType,
    dimension?: ListDimension
  ): Promise<ListItem[]> {
    return this.store.list(listType, dimension);
  }

  async addToBlackList(
    dimension: ListDimension,
    value: string,
    options?: { expiresAt?: number; description?: string; source?: string }
  ): Promise<ListItem> {
    return this.addItem({
      listType: ListType.BLACK,
      dimension,
      value,
      ...options,
    });
  }

  async addToWhiteList(
    dimension: ListDimension,
    value: string,
    options?: { expiresAt?: number; description?: string; source?: string }
  ): Promise<ListItem> {
    return this.addItem({
      listType: ListType.WHITE,
      dimension,
      value,
      ...options,
    });
  }

  async addToGrayList(
    dimension: ListDimension,
    value: string,
    options?: { expiresAt?: number; description?: string; source?: string }
  ): Promise<ListItem> {
    return this.addItem({
      listType: ListType.GRAY,
      dimension,
      value,
      ...options,
    });
  }

  private startAutoCleanup(): void {
    const interval = this.config.autoCleanupInterval || 60 * 60 * 1000;
    this.cleanupTimer = setInterval(async () => {
      try {
        const removed = await this.store.clearExpired();
        if (removed > 0) {
          console.log(`[ListService] Cleaned up ${removed} expired list items`);
        }
      } catch (e) {
        console.error('[ListService] Cleanup error:', e);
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

export function createListService(
  store?: IListStore,
  config?: ListServiceConfig
): ListService {
  return new ListService(store || createInMemoryListStore(), config);
}
