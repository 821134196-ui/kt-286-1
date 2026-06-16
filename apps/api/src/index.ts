import fastify, { FastifyInstance } from 'fastify';
import {
  RiskEngine,
  createRiskEngine,
  createExampleRuleSet,
} from '@risk-engine/engine';
import {
  EventContext,
  DecisionAction,
  ListType,
  ListDimension,
} from '@risk-engine/common';


interface DecisionRequest {
  event: EventContext;
  ruleSetId?: string;
  version?: number;
}

interface ListItemRequest {
  listType: ListType;
  dimension: ListDimension;
  value: string;
  description?: string;
  expiresAt?: number;
  source?: string;
}

export class RiskEngineApi {
  private app: FastifyInstance;
  private engine: RiskEngine;
  private port: number;

  constructor(port: number = 3000) {
    this.port = port;
    this.app = fastify({ logger: true });
    this.engine = createRiskEngine(undefined, {
      defaultRuleSetId: 'login-rules',
    });

    this.setupRoutes();
    this.initializeExampleData();
  }

  private setupRoutes(): void {
    this.app.get('/health', async () => {
      return { status: 'ok', ...this.engine.getStats() };
    });

    this.app.post<{ Body: DecisionRequest }>('/api/v1/decision', async (request, reply) => {
      try {
        const result = await this.engine.decide({
          event: request.body.event,
          ruleSetId: request.body.ruleSetId,
          version: request.body.version,
        });
        return result;
      } catch (error) {
        reply.status(400);
        return { error: (error as Error).message };
      }
    });

    this.app.get('/api/v1/decision/:id', async (request) => {
      const { id } = request.params as { id: string };
      return this.engine.getExplanation(id);
    });

    this.app.get('/api/v1/decisions', async (request) => {
      const query = request.query as Record<string, string>;
      return this.engine.queryDecisions({
        eventId: query.eventId,
        decisionId: query.decisionId,
        eventType: query.eventType as EventContext['eventType'],
        action: query.action as DecisionAction,
        startTime: query.startTime ? parseInt(query.startTime) : undefined,
        endTime: query.endTime ? parseInt(query.endTime) : undefined,
      });
    });

    this.app.post<{ Body: ListItemRequest }>('/api/v1/lists', async (request) => {
      const { listType, dimension, value, description, expiresAt, source } = request.body;
      
      if (listType === ListType.BLACK) {
        return this.engine.addToBlackList(dimension, value, { description, expiresAt, source });
      } else if (listType === ListType.WHITE) {
        return this.engine.addToWhiteList(dimension, value, { description, expiresAt, source });
      } else {
        return this.engine.addToGrayList(dimension, value, { description, expiresAt, source });
      }
    });

    this.app.get('/api/v1/lists', async (request) => {
      const query = request.query as Record<string, string>;
      return this.engine.getListService().list(
        query.listType as ListType,
        query.dimension as ListDimension
      );
    });

    this.app.delete('/api/v1/lists/:id', async (request) => {
      const { id } = request.params as { id: string };
      const success = await this.engine.removeFromList(id);
      return { success };
    });

    this.app.get('/api/v1/rulesets', async () => {
      return this.engine.listRuleSets();
    });

    this.app.get('/api/v1/rulesets/:id', async (request) => {
      const { id } = request.params as { id: string };
      const query = request.query as Record<string, string>;
      return this.engine.getRuleSet(id, query.version ? parseInt(query.version) : undefined);
    });

    this.app.post('/api/v1/replay', async (request) => {
      const body = request.body as {
        events: EventContext[];
        ruleSetId: string;
        version: number;
      };
      return this.engine.replay(body.events, body.ruleSetId, body.version);
    });

    this.app.post('/api/v1/replay/compare', async (request) => {
      const body = request.body as {
        events: EventContext[];
        ruleSetId: string;
        versionA: number;
        versionB: number;
      };
      return this.engine.compareVersions(
        body.events,
        body.ruleSetId,
        body.versionA,
        body.versionB
      );
    });

    this.app.post('/api/v1/gray', async (request) => {
      const body = request.body as {
        ruleSetId: string;
        version: number;
        grayRatio: number;
        enabled: boolean;
      };
      this.engine.configureGray(body);
      return { success: true };
    });
  }

  private initializeExampleData(): void {
    const ruleSet = createExampleRuleSet();
    this.engine.registerRuleSet(ruleSet);
    console.log('[API] Example ruleset registered: login-rules v1');
  }

  async start(): Promise<void> {
    try {
      await this.app.listen({ port: this.port, host: '0.0.0.0' });
      console.log(`Risk Engine API running on http://localhost:${this.port}`);
    } catch (err) {
      this.app.log.error(err);
      process.exit(1);
    }
  }

  async stop(): Promise<void> {
    await this.engine.stop();
    await this.app.close();
  }

  getEngine(): RiskEngine {
    return this.engine;
  }
}

if (require.main === module) {
  const api = new RiskEngineApi(3000);
  api.start();

  process.on('SIGTERM', async () => {
    await api.stop();
    process.exit(0);
  });
}

export default RiskEngineApi;
