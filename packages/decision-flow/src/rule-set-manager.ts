import { RuleSet } from '@risk-engine/common';
import { IRuleSetManager } from './types';

export class RuleSetManager implements IRuleSetManager {
  private ruleSets: Map<string, Map<number, RuleSet>> = new Map();
  private latestVersions: Map<string, number> = new Map();

  register(ruleSet: RuleSet): void {
    if (!ruleSet.id) {
      throw new Error('RuleSet ID is required');
    }
    if (ruleSet.version === undefined || ruleSet.version === null) {
      throw new Error('RuleSet version is required');
    }

    let versions = this.ruleSets.get(ruleSet.id);
    if (!versions) {
      versions = new Map();
      this.ruleSets.set(ruleSet.id, versions);
    }

    if (versions.has(ruleSet.version)) {
      throw new Error(
        `RuleSet ${ruleSet.id} version ${ruleSet.version} already exists`
      );
    }

    versions.set(ruleSet.version, ruleSet);

    const currentLatest = this.latestVersions.get(ruleSet.id) || 0;
    if (ruleSet.version > currentLatest) {
      this.latestVersions.set(ruleSet.id, ruleSet.version);
    }
  }

  get(id: string, version?: number): RuleSet | null {
    const versions = this.ruleSets.get(id);
    if (!versions) return null;

    if (version !== undefined && version !== null) {
      return versions.get(version) || null;
    }

    const latestVersion = this.latestVersions.get(id);
    if (latestVersion === undefined) return null;

    return versions.get(latestVersion) || null;
  }

  list(): RuleSet[] {
    const result: RuleSet[] = [];
    for (const [, versions] of this.ruleSets) {
      for (const [, ruleSet] of versions) {
        result.push(ruleSet);
      }
    }
    return result;
  }

  update(ruleSet: RuleSet): RuleSet {
    const versions = this.ruleSets.get(ruleSet.id);
    if (!versions || !versions.has(ruleSet.version)) {
      throw new Error(
        `RuleSet ${ruleSet.id} version ${ruleSet.version} does not exist`
      );
    }
    versions.set(ruleSet.version, ruleSet);
    return ruleSet;
  }

  remove(id: string, version?: number): boolean {
    if (version !== undefined && version !== null) {
      const versions = this.ruleSets.get(id);
      if (!versions) return false;
      const deleted = versions.delete(version);
      if (deleted && versions.size === 0) {
        this.ruleSets.delete(id);
        this.latestVersions.delete(id);
      } else if (deleted) {
        const latestVersion = this.latestVersions.get(id);
        if (latestVersion === version) {
          const maxVersion = Math.max(...Array.from(versions.keys()));
          this.latestVersions.set(id, maxVersion);
        }
      }
      return deleted;
    }

    return this.ruleSets.delete(id) && this.latestVersions.delete(id);
  }

  getLatestVersion(id: string): number | null {
    return this.latestVersions.get(id) || null;
  }

  listVersions(id: string): number[] {
    const versions = this.ruleSets.get(id);
    if (!versions) return [];
    return Array.from(versions.keys()).sort((a, b) => b - a);
  }
}

export function createRuleSetManager(): RuleSetManager {
  return new RuleSetManager();
}
