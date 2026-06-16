import * as crypto from 'crypto';
import {
  DecisionLog,
  EventContext,
  DecisionResult,
  DecisionAction,
  IAuditLogger,
} from '@risk-engine/common';
import { IAuditStore, DecisionExplanation } from './types';
import {
  InMemoryAuditStore,
  createInMemoryAuditStore,
} from './in-memory-audit-store';
import {
  ExplanationGenerator,
  createExplanationGenerator,
} from './explanation-generator';

export class AuditLogger implements IAuditLogger {
  private store: IAuditStore;
  private explanationGenerator: ExplanationGenerator;
  private asyncLogger: boolean = true;
  private pendingLogs: DecisionLog[] = [];
  private flushTimer?: NodeJS.Timeout;

  constructor(
    store?: IAuditStore,
    explanationGenerator?: ExplanationGenerator,
    options?: { asyncLogger?: boolean; flushIntervalMs?: number }
  ) {
    this.store = store || createInMemoryAuditStore();
    this.explanationGenerator =
      explanationGenerator || createExplanationGenerator();

    if (options?.asyncLogger !== undefined) {
      this.asyncLogger = options.asyncLogger;
    }

    if (this.asyncLogger) {
      const interval = options?.flushIntervalMs || 1000;
      this.flushTimer = setInterval(() => this.flush(), interval);
    }
  }

  async log(log: DecisionLog): Promise<void> {
    if (this.asyncLogger) {
      this.pendingLogs.push(log);
      if (this.pendingLogs.length >= 1000) {
        await this.flush();
      }
    } else {
      await this.store.save(log);
    }
  }

  async logDecision(
    eventContext: EventContext,
    result: DecisionResult
  ): Promise<void> {
    const log: DecisionLog = {
      id: crypto.randomUUID(),
      decisionId: result.decisionId,
      eventId: result.eventId,
      eventType: eventContext.eventType,
      eventContext,
      result,
      timestamp: Date.now(),
    };
    await this.log(log);
  }

  async query(
    filters: Partial<{
      eventId: string;
      decisionId: string;
      eventType: string;
      action: DecisionAction;
      startTime: number;
      endTime: number;
    }>
  ): Promise<DecisionLog[]> {
    await this.flush();
    return this.store.query(filters);
  }

  async getDecision(decisionId: string): Promise<DecisionLog | null> {
    await this.flush();
    return this.store.findById(decisionId);
  }

  async explain(decisionId: string): Promise<DecisionExplanation | null> {
    const log = await this.getDecision(decisionId);
    if (!log) return null;

    const explanations = this.explanationGenerator.generate(log.result.hitRules);
    const summary = this.explanationGenerator.summarize(explanations);

    return {
      decisionId: log.decisionId,
      eventId: log.eventId,
      action: log.result.action,
      totalScore: log.result.score,
      timestamp: log.timestamp,
      executionTimeMs: log.result.executionTimeMs,
      explanations,
      summary,
    };
  }

  async count(
    filters: Parameters<typeof this.store.query>[0]
  ): Promise<number> {
    await this.flush();
    return this.store.count(filters);
  }

  private async flush(): Promise<void> {
    if (this.pendingLogs.length === 0) return;

    const logs = [...this.pendingLogs];
    this.pendingLogs = [];

    try {
      for (const log of logs) {
        await this.store.save(log);
      }
    } catch (e) {
      console.error('[AuditLogger] Flush error:', e);
      this.pendingLogs.unshift(...logs);
    }
  }

  async stop(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = undefined;
    }
    await this.flush();
  }

  getStore(): IAuditStore {
    return this.store;
  }
}

export function createAuditLogger(
  store?: IAuditStore,
  explanationGenerator?: ExplanationGenerator,
  options?: { asyncLogger?: boolean; flushIntervalMs?: number }
): AuditLogger {
  return new AuditLogger(store, explanationGenerator, options);
}
