import * as crypto from 'crypto';
import { DecisionLog, DecisionAction, EventContext, DecisionResult } from '@risk-engine/common';
import { IAuditStore } from './types';

export class InMemoryAuditStore implements IAuditStore {
  private logs: Map<string, DecisionLog> = new Map();
  private byEventId: Map<string, string[]> = new Map();
  private byDecisionId: Map<string, string> = new Map();
  private byEventType: Map<string, string[]> = new Map();
  private byAction: Map<string, string[]> = new Map();
  private byUserId: Map<string, string[]> = new Map();
  private byRuleId: Map<string, string[]> = new Map();
  private byTimestamp: string[] = [];

  async save(log: DecisionLog): Promise<void> {
    if (!log.id) {
      log.id = crypto.randomUUID();
    }

    this.logs.set(log.id, log);

    this.byDecisionId.set(log.decisionId, log.id);

    if (log.eventId) {
      const list = this.byEventId.get(log.eventId) || [];
      list.push(log.id);
      this.byEventId.set(log.eventId, list);
    }

    if (log.eventType) {
      const list = this.byEventType.get(log.eventType) || [];
      list.push(log.id);
      this.byEventType.set(log.eventType, list);
    }

    if (log.result?.action) {
      const list = this.byAction.get(log.result.action) || [];
      list.push(log.id);
      this.byAction.set(log.result.action, list);
    }

    const userId = log.eventContext?.userId;
    if (userId) {
      const list = this.byUserId.get(userId) || [];
      list.push(log.id);
      this.byUserId.set(userId, list);
    }

    if (log.result?.hitRules) {
      for (const hit of log.result.hitRules) {
        const list = this.byRuleId.get(hit.ruleId) || [];
        if (!list.includes(log.id)) {
          list.push(log.id);
          this.byRuleId.set(hit.ruleId, list);
        }
      }
    }

    this.byTimestamp.push(log.id);
  }

  async findById(id: string): Promise<DecisionLog | null> {
    return this.logs.get(id) || null;
  }

  async query(
    filters: Partial<{
      eventId: string;
      decisionId: string;
      eventType: string;
      action: DecisionAction;
      startTime: number;
      endTime: number;
      userId: string;
      ruleId: string;
    }>
  ): Promise<DecisionLog[]> {
    let candidateIds: Set<string> | null = null;

    if (filters.decisionId) {
      const id = this.byDecisionId.get(filters.decisionId);
      if (id) {
        candidateIds = new Set([id]);
      } else {
        return [];
      }
    }

    if (filters.eventId) {
      const ids = this.byEventId.get(filters.eventId) || [];
      candidateIds = candidateIds
        ? new Set([...candidateIds].filter(id => ids.includes(id)))
        : new Set(ids);
    }

    if (filters.eventType) {
      const ids = this.byEventType.get(filters.eventType) || [];
      candidateIds = candidateIds
        ? new Set([...candidateIds].filter(id => ids.includes(id)))
        : new Set(ids);
    }

    if (filters.action) {
      const ids = this.byAction.get(filters.action) || [];
      candidateIds = candidateIds
        ? new Set([...candidateIds].filter(id => ids.includes(id)))
        : new Set(ids);
    }

    if (filters.userId) {
      const ids = this.byUserId.get(filters.userId) || [];
      candidateIds = candidateIds
        ? new Set([...candidateIds].filter(id => ids.includes(id)))
        : new Set(ids);
    }

    if (filters.ruleId) {
      const ids = this.byRuleId.get(filters.ruleId) || [];
      candidateIds = candidateIds
        ? new Set([...candidateIds].filter(id => ids.includes(id)))
        : new Set(ids);
    }

    const idsToCheck = candidateIds ? Array.from(candidateIds) : this.byTimestamp;

    const results: DecisionLog[] = [];
    for (const id of idsToCheck) {
      const log = this.logs.get(id);
      if (!log) continue;

      if (filters.startTime !== undefined && log.timestamp < filters.startTime) {
        continue;
      }
      if (filters.endTime !== undefined && log.timestamp > filters.endTime) {
        continue;
      }

      results.push(log);
    }

    return results.sort((a, b) => b.timestamp - a.timestamp);
  }

  async count(
    filters: Parameters<IAuditStore['query']>[0]
  ): Promise<number> {
    const results = await this.query(filters);
    return results.length;
  }

  async clear(before?: number): Promise<number> {
    let count = 0;
    const threshold = before || Date.now() - 30 * 24 * 60 * 60 * 1000;

    for (const [id, log] of this.logs) {
      if (log.timestamp < threshold) {
        this.logs.delete(id);
        this.byDecisionId.delete(log.decisionId);
        count++;
      }
    }

    this.byEventId.clear();
    this.byEventType.clear();
    this.byAction.clear();
    this.byUserId.clear();
    this.byRuleId.clear();
    this.byTimestamp = [];

    for (const [id, log] of this.logs) {
      if (log.eventId) {
        const list = this.byEventId.get(log.eventId) || [];
        list.push(id);
        this.byEventId.set(log.eventId, list);
      }
      if (log.eventType) {
        const list = this.byEventType.get(log.eventType) || [];
        list.push(id);
        this.byEventType.set(log.eventType, list);
      }
      if (log.result?.action) {
        const list = this.byAction.get(log.result.action) || [];
        list.push(id);
        this.byAction.set(log.result.action, list);
      }
      const userId = log.eventContext?.userId;
      if (userId) {
        const list = this.byUserId.get(userId) || [];
        list.push(id);
        this.byUserId.set(userId, list);
      }
      if (log.result?.hitRules) {
        for (const hit of log.result.hitRules) {
          const list = this.byRuleId.get(hit.ruleId) || [];
          if (!list.includes(id)) {
            list.push(id);
            this.byRuleId.set(hit.ruleId, list);
          }
        }
      }
      this.byTimestamp.push(id);
    }

    return count;
  }

  getAll(): DecisionLog[] {
    return Array.from(this.logs.values()).sort((a, b) => b.timestamp - a.timestamp);
  }
}

export function createInMemoryAuditStore(): InMemoryAuditStore {
  return new InMemoryAuditStore();
}
