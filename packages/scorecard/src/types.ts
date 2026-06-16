import { Scorecard, DecisionAction, HitDetail } from '@risk-engine/common';

export interface ScoreEvaluationInput {
  hitRules: HitDetail[];
  ruleScores: Map<string, number>;
}

export interface ScoreResult {
  totalScore: number;
  itemScores: {
    ruleId: string;
    score: number;
    weight: number;
    weightedScore: number;
  }[];
  action: DecisionAction;
  matchedThreshold?: {
    minScore: number;
    maxScore: number;
    action: DecisionAction;
  };
}

export interface IScorecardService {
  evaluate(
    scorecard: Scorecard,
    input: ScoreEvaluationInput
  ): ScoreResult;

  validate(scorecard: Scorecard): { valid: boolean; errors: string[] };
}
