import { ListItem, ListType, ListDimension } from '@risk-engine/common';

export interface IListStore {
  add(item: Omit<ListItem, 'id' | 'createdAt'>): Promise<ListItem>;
  remove(id: string): Promise<boolean>;
  findOne(
    listType: ListType,
    dimension: ListDimension,
    value: string
  ): Promise<ListItem | null>;
  findMany(
    checks: { listType: ListType; dimension: ListDimension; value: string }[]
  ): Promise<(ListItem | null)[]>;
  list(listType?: ListType, dimension?: ListDimension): Promise<ListItem[]>;
  clearExpired(): Promise<number>;
}

export interface ListServiceConfig {
  autoCleanupInterval?: number;
  enableAutoCleanup?: boolean;
}
