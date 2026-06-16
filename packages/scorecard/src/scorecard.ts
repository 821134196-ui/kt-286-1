import { Scorecard, DecisionAction, HitDetail } from '@risk-engine/common';
import { ScoreEvaluationInput, ScoreResult, IScorecardService } from './types';

export class ScorecardService implements IScorecardService {
  evaluate(
    scorecard: Scorecard,
    input: ScoreEvaluationInput
  ): ScoreResult {
    const itemScores: ScoreResult['itemScores'] = [];
    let totalScore = 0;

    const hitRuleIds = new Set(input.hitRules.map(r => r.ruleId));

    for (const item of scorecard.items) {
      const baseScore = input.ruleScores.get(item.ruleId) || 0;
      const isHit = hitRuleIds.has(item.ruleId);
      const effectiveScore = isHit ? baseScore : 0;
      const weightedScore = effectiveScore * item.weight;

      if (isHit) {
        totalScore += weightedScore;
      }

      itemScores.push({
        ruleId: item.ruleId,
        score: effectiveScore,
        weight: item.weight,
        weightedScore,
      });
    }

    const matchedThreshold = this.matchThreshold(scorecard, totalScore);

    return {
      totalScore,
      itemScores,
      action: matchedThreshold?.action || DecisionAction.ALLOW,
      matchedThreshold,
    };
  }

  validate(scorecard: Scorecard): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!scorecard.id) {
      errors.push('Scorecard ID is required');
    }
    if (!scorecard.name) {
      errors.push('Scorecard name is required');
    }
    if (!scorecard.items || scorecard.items.length === 0) {
      errors.push('Scorecard must have at least one item');
    }
    if (!scorecard.thresholds || scorecard.thresholds.length === 0) {
      errors.push('Scorecard must have at least one threshold');
    }

    const ruleIds = new Set<string>();
    scorecard.items?.forEach((item, index) => {
      if (!item.ruleId) {
        errors.push(`Item ${index} is missing ruleId`);
      } else {
        if (ruleIds.has(item.ruleId)) {
          errors.push(`Duplicate ruleId: ${item.ruleId}`);
        }
        ruleIds.add(item.ruleId);
      }
      if (item.weight < 0) {
        errors.push(`Item ${item.ruleId} has negative weight`);
      }
    });

    scorecard.thresholds?.forEach((threshold, index) => {
      if (threshold.minScore === undefined || threshold.minScore === null) {
        errors.push(`Threshold ${index} is missing minScore`);
      }
      if (threshold.maxScore === undefined || threshold.maxScore === null) {
        errors.push(`Threshold ${index} is missing maxScore`);
      }
      if (threshold.minScore > threshold.maxScore) {
        errors.push(
          `Threshold ${index} has minScore > maxScore`
        );
      }
      if (!threshold.action) {
        errors.push(`Threshold ${index} is missing action`);
      }
    });

    if (scorecard.thresholds && scorecard.thresholds.length > 1) {
      const sorted = [...scorecard.thresholds].sort(
        (a, b) => a.minScore - b.minScore
      );
      for (let i = 0; i < sorted.length - 1; i++) {
        if (sorted[i].maxScore >= sorted[i + 1].minScore) {
          errors.push(`Overlapping thresholds at index ${i}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  private matchThreshold(
    scorecard: Scorecard,
    totalScore: number
  ): ScoreResult['matchedThreshold'] {
    const sorted = [...scorecard.thresholds].sort(
      (a, b) => b.minScore - a.minScore
    );
    return sorted.find(
      t => totalScore >= t.minScore && totalScore <= t.maxScore
    );
  }
}

export function createScorecardService(): ScorecardService {
  return new ScorecardService();
}
