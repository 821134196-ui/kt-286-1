import * as crypto from 'crypto';
import {
  DecisionResult,
  ReplayResult,
  DecisionAction,
  HitDetail,
} from '@risk-engine/common';
import { DSLEvaluator } from '@risk-engine/dsl';
import { DecisionFlow } from '@risk-engine/decision-flow';
import { IReplayEngine, ReplayEvent, ReplayOptions } from './types';

export class ReplayEngine implements IReplayEngine {
  async replay(
    events: ReplayEvent[],
    options: ReplayOptions,
    decisionFlow: DecisionFlow,
    evaluator: DSLEvaluator
  ): Promise<ReplayResult> {
    const startTime = Date.now();
    const results: DecisionResult[] = [];
    const hitRuleCounts: Record<string, number> = {};
    let actionCounts = {
      [DecisionAction.ALLOW]: 0,
      [DecisionAction.BLOCK]: 0,
      [DecisionAction.CAPTCHA]: 0,
      [DecisionAction.MANUAL_REVIEW]: 0,
    };
    let hitCount = 0;
    let falsePositiveCount = 0;

    const parallelism = options.parallelism || 1;

    for (let i = 0; i < events.length; i += parallelism) {
      const batch = events.slice(i, i + parallelism);
      const batchResults = await Promise.all(
        batch.map(event =>
          decisionFlow.execute(
            event,
            options.ruleSetId,
            evaluator,
            undefined,
            options.version
          )
        )
      );

      for (let j = 0; j < batchResults.length; j++) {
        const result = batchResults[j];
        const event = batch[j];
        results.push(result);

        if (result.hitRules.length > 0) {
          hitCount++;
        }

        actionCounts[result.action as keyof typeof actionCounts]++;

        for (const hit of result.hitRules) {
          hitRuleCounts[hit.ruleId] = (hitRuleCounts[hit.ruleId] || 0) + 1;
        }

        if (
          event.expectedAction &&
          event.expectedAction === DecisionAction.ALLOW &&
          result.action !== DecisionAction.ALLOW
        ) {
          falsePositiveCount++;
        }
      }
    }

    const totalEvents = events.length;
    const replayResult: ReplayResult = {
      replayId: crypto.randomUUID(),
      ruleSetId: options.ruleSetId,
      ruleSetVersion: options.version,
      totalEvents,
      hitCount,
      blockCount: actionCounts[DecisionAction.BLOCK],
      allowCount: actionCounts[DecisionAction.ALLOW],
      captchaCount: actionCounts[DecisionAction.CAPTCHA],
      manualReviewCount: actionCounts[DecisionAction.MANUAL_REVIEW],
      falsePositiveRate: totalEvents > 0 ? falsePositiveCount / totalEvents : 0,
      hitRules: hitRuleCounts,
      executionTimeMs: Date.now() - startTime,
    };

    return replayResult;
  }

  async compareVersions(
    events: ReplayEvent[],
    ruleSetId: string,
    versionA: number,
    versionB: number,
    decisionFlow: DecisionFlow,
    evaluator: DSLEvaluator
  ): Promise<{
    versionA: ReplayResult;
    versionB: ReplayResult;
    differences: Array<{
      eventId: string;
      actionA: string;
      actionB: string;
      hitRulesA: HitDetail[];
      hitRulesB: HitDetail[];
    }>;
  }> {
    const [resultA, resultB] = await Promise.all([
      this.replay(
        events,
        { ruleSetId, version: versionA },
        decisionFlow,
        evaluator
      ),
      this.replay(
        events,
        { ruleSetId, version: versionB },
        decisionFlow,
        evaluator
      ),
    ]);

    const differences: Array<{
      eventId: string;
      actionA: string;
      actionB: string;
      hitRulesA: HitDetail[];
      hitRulesB: HitDetail[];
    }> = [];

    for (const event of events) {
      const [decisionA, decisionB] = await Promise.all([
        decisionFlow.execute(event, ruleSetId, evaluator, undefined, versionA),
        decisionFlow.execute(event, ruleSetId, evaluator, undefined, versionB),
      ]);

      if (decisionA.action !== decisionB.action) {
        differences.push({
          eventId: event.eventId,
          actionA: decisionA.action,
          actionB: decisionB.action,
          hitRulesA: decisionA.hitRules,
          hitRulesB: decisionB.hitRules,
        });
      }
    }

    return {
      versionA: resultA,
      versionB: resultB,
      differences,
    };
  }

  async generateReport(replayResult: ReplayResult): Promise<string> {
    const hitRate =
      replayResult.totalEvents > 0
        ? ((replayResult.hitCount / replayResult.totalEvents) * 100).toFixed(2)
        : '0.00';
    const blockRate =
      replayResult.totalEvents > 0
        ? ((replayResult.blockCount / replayResult.totalEvents) * 100).toFixed(2)
        : '0.00';

    const topRules = Object.entries(replayResult.hitRules)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([ruleId, count]) => `  ${ruleId}: ${count}`)
      .join('\n');

    return `
Replay Report
=============
Replay ID: ${replayResult.replayId}
RuleSet: ${replayResult.ruleSetId} v${replayResult.ruleSetVersion}

Statistics:
  Total Events: ${replayResult.totalEvents}
  Execution Time: ${replayResult.executionTimeMs}ms
  Hit Rate: ${hitRate}%
  Block Rate: ${blockRate}%
  False Positive Rate: ${(
    (replayResult.falsePositiveRate || 0) * 100
  ).toFixed(2)}%

Action Distribution:
  ALLOW: ${replayResult.allowCount}
  BLOCK: ${replayResult.blockCount}
  CAPTCHA: ${replayResult.captchaCount}
  MANUAL_REVIEW: ${replayResult.manualReviewCount}

Top Hit Rules:
${topRules}
    `.trim();
  }
}

export function createReplayEngine(): ReplayEngine {
  return new ReplayEngine();
}
