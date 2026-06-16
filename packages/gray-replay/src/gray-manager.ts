import * as crypto from 'crypto';
import { EventContext, GrayConfig, DecisionAction } from '@risk-engine/common';
import { IGrayManager, GrayDecisionResult } from './types';
import { DSLEvaluator } from '@risk-engine/dsl';
import { DecisionFlow } from '@risk-engine/decision-flow';

export class GrayManager implements IGrayManager {
  private configs: Map<string, GrayConfig> = new Map();

  registerConfig(config: GrayConfig): void {
    if (!config.ruleSetId) {
      throw new Error('ruleSetId is required');
    }
    if (config.grayRatio < 0 || config.grayRatio > 100) {
      throw new Error('grayRatio must be between 0 and 100');
    }
    this.configs.set(config.ruleSetId, config);
  }

  getConfig(ruleSetId: string): GrayConfig | null {
    return this.configs.get(ruleSetId) || null;
  }

  shouldUseGray(ruleSetId: string, event: EventContext): boolean {
    const config = this.configs.get(ruleSetId);
    if (!config || !config.enabled) return false;
    if (config.grayRatio === 0) return false;
    if (config.grayRatio === 100) return true;

    if (config.includeUsers?.includes(event.userId || '')) {
      return true;
    }
    if (config.excludeUsers?.includes(event.userId || '')) {
      return false;
    }

    const hashField = config.hashField || 'userId';
    const value = event[hashField] || event.eventId;
    const hash = this.consistentHash(String(value));
    return hash < config.grayRatio;
  }

  async executeWithGray(
    event: EventContext,
    ruleSetId: string,
    decisionFlow: DecisionFlow,
    evaluator: DSLEvaluator
  ): Promise<GrayDecisionResult> {
    const config = this.configs.get(ruleSetId);
    const useGray = config && this.shouldUseGray(ruleSetId, event);

    const productionVersion =
      decisionFlow.ruleSetManager.getLatestVersion(ruleSetId) || 1;

    const productionResult = await decisionFlow.execute(
      event,
      ruleSetId,
      evaluator,
      undefined,
      productionVersion
    );

    if (!useGray || !config) {
      return {
        useGray: false,
        productionVersion,
        productionResult,
      };
    }

    const grayResult = await decisionFlow.execute(
      event,
      ruleSetId,
      evaluator,
      undefined,
      config.version
    );

    grayResult.isGray = true;

    return {
      useGray: true,
      grayVersion: config.version,
      productionVersion,
      productionResult,
      grayResult,
    };
  }

  updateConfig(config: GrayConfig): GrayConfig {
    if (!this.configs.has(config.ruleSetId)) {
      throw new Error(`Config for ruleSet ${config.ruleSetId} not found`);
    }
    this.configs.set(config.ruleSetId, config);
    return config;
  }

  removeConfig(ruleSetId: string): boolean {
    return this.configs.delete(ruleSetId);
  }

  private consistentHash(value: string): number {
    const hash = crypto.createHash('md5').update(value).digest('hex');
    const hashNum = parseInt(hash.substring(0, 8), 16);
    return (hashNum % 100) + 1;
  }

  listConfigs(): GrayConfig[] {
    return Array.from(this.configs.values());
  }
}

export function createGrayManager(): GrayManager {
  return new GrayManager();
}
