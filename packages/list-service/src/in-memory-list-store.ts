import { ListItem, ListType, ListDimension } from '@risk-engine/common';
import { IListStore } from './types';
import * as crypto from 'crypto';

export class InMemoryListStore implements IListStore {
  private items: Map<string, ListItem> = new Map();
  private index: Map<string, string> = new Map();

  private getIndexKey(
    listType: ListType,
    dimension: ListDimension,
    value: string
  ): string {
    return `${listType}:${dimension}:${value}`;
  }

  async add(item: Omit<ListItem, 'id' | 'createdAt'>): Promise<ListItem> {
    const id = crypto.randomUUID();
    const now = Date.now();
    const listItem: ListItem = {
      ...item,
      id,
      createdAt: now,
    };

    this.items.set(id, listItem);
    this.index.set(
      this.getIndexKey(item.listType, item.dimension, item.value),
      id
    );

    return listItem;
  }

  async remove(id: string): Promise<boolean> {
    const item = this.items.get(id);
    if (!item) return false;

    this.items.delete(id);
    this.index.delete(this.getIndexKey(item.listType, item.dimension, item.value));
    return true;
  }

  async findOne(
    listType: ListType,
    dimension: ListDimension,
    value: string
  ): Promise<ListItem | null> {
    const indexKey = this.getIndexKey(listType, dimension, value);
    const id = this.index.get(indexKey);
    if (!id) return null;

    const item = this.items.get(id);
    if (!item) return null;

    if (item.expiresAt && item.expiresAt < Date.now()) {
      await this.remove(id);
      return null;
    }

    return item;
  }

  async findMany(
    checks: { listType: ListType; dimension: ListDimension; value: string }[]
  ): Promise<(ListItem | null)[]> {
    return Promise.all(
      checks.map(check => this.findOne(check.listType, check.dimension, check.value))
    );
  }

  async list(
    listType?: ListType,
    dimension?: ListDimension
  ): Promise<ListItem[]> {
    const items = Array.from(this.items.values());
    return items.filter(item => {
      if (listType && item.listType !== listType) return false;
      if (dimension && item.dimension !== dimension) return false;
      if (item.expiresAt && item.expiresAt < Date.now()) return false;
      return true;
    });
  }

  async clearExpired(): Promise<number> {
    const now = Date.now();
    let count = 0;
    for (const [id, item] of this.items) {
      if (item.expiresAt && item.expiresAt < now) {
        await this.remove(id);
        count++;
      }
    }
    return count;
  }
}

export function createInMemoryListStore(): InMemoryListStore {
  return new InMemoryListStore();
}
