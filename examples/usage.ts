import {
  createRiskEngine,
  createExampleRuleSet,
} from '../packages/engine/src';
import {
  DecisionAction,
  ListType,
  ListDimension,
  Operator,
  RuleConditionType,
  EventContext,
} from '../packages/common/src';
import { createDSLParser } from '../packages/dsl/src/parser';
import { MetricAggregation, WindowType } from '../packages/common/src/constants';

function createReplayEvent(overrides: Partial<EventContext> = {}): EventContext {
  return {
    eventId: `evt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    eventType: 'LOGIN',
    timestamp: Date.now(),
    userId: `user-${Math.random().toString(36).substr(2, 6)}`,
    phone: `138${Math.floor(Math.random() * 100000000).toString().padStart(8, '0')}`,
    deviceId: `dev-${Math.random().toString(36).substr(2, 10)}`,
    ip: `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`,
    ...overrides,
  };
}

async function main() {
  console.log('=== Risk Engine Usage Example ===\n');

  const engine = createRiskEngine(undefined, {
    defaultRuleSetId: 'login-rules',
  });

  const ruleSet = createExampleRuleSet();
  engine.registerRuleSet(ruleSet);
  console.log('✓ Example ruleset registered');

  console.log('\n--- Adding test list items ---');
  await engine.addToBlackList(ListDimension.IP, '192.168.1.100', {
    description: '恶意攻击IP',
    source: 'manual',
  });
  await engine.addToWhiteList(ListDimension.ACCOUNT, 'user-vip001', {
    description: 'VIP白名单用户',
  });
  console.log('✓ Test list items added');

  console.log('\n--- Test 1: 黑名单IP登录 ---');
  const event1 = createReplayEvent({
    ip: '192.168.1.100',
    userId: 'user-001',
  });
  const result1 = await engine.decide({ event: event1 });
  console.log(`  Action: ${result1.action}`);
  console.log(`  Hit Rules: ${result1.hitRules.map(r => r.ruleName).join(', ')}`);
  console.log(`  Execution Time: ${result1.executionTimeMs}ms`);

  console.log('\n--- Test 2: 白名单用户登录 ---');
  const event2 = createReplayEvent({
    userId: 'user-vip001',
  });
  const result2 = await engine.decide({ event: event2 });
  console.log(`  Action: ${result2.action}`);
  console.log(`  Hit Rules: ${result2.hitRules.map(r => r.ruleName).join(', ')}`);

  console.log('\n--- Test 3: 模拟登录失败累计 ---');
  const metricsStore = engine.getMetricsStore();
  const userId = 'user-test-003';
  for (let i = 0; i < 6; i++) {
    metricsStore.recordSync('login_failures', 1, { userId });
  }
  console.log('  累计 6 次登录失败');

  const event3 = createReplayEvent({ userId });
  const result3 = await engine.decide({ event: event3 });
  console.log(`  Action: ${result3.action}`);
  console.log(`  Hit Rules: ${result3.hitRules.map(r => r.ruleName).join(', ')}`);
  console.log(`  Score: ${result3.score}`);

  console.log('\n--- Test 4: 正常用户登录 ---');
  const event4 = createReplayEvent({
    userId: 'user-normal-004',
  });
  const result4 = await engine.decide({ event: event4 });
  console.log(`  Action: ${result4.action}`);
  console.log(`  Hit Rules: ${result4.hitRules.length > 0 ? result4.hitRules.map(r => r.ruleName).join(', ') : 'None'}`);

  console.log('\n--- Test 5: 查询决策可解释性 ---');
  const explanation = await engine.getExplanation(result1.decisionId);
  if (explanation) {
    console.log(`  Summary: ${explanation.summary}`);
    console.log(`  Rule Explanations:`);
    explanation.explanations.forEach(exp => {
      console.log(`    - ${exp.ruleName}: ${exp.description}`);
      console.log(`      Evidence: ${JSON.stringify(exp.evidence)}`);
    });
  }

  console.log('\n--- Test 6: DSL 解析器验证 ---');
  const parser = createDSLParser();
  const ast = parser.parseRuleSet(ruleSet);
  console.log(`  Parsed ${ast.length} rules from ruleset`);
  console.log(`  Rules (by priority):`);
  ast.forEach((rule, i) => {
    console.log(`    ${i + 1}. [${rule.priority}] ${rule.ruleName} -> ${rule.action}`);
  });

  console.log('\n--- Test 7: 灰度配置 ---');
  engine.configureGray({
    ruleSetId: 'login-rules',
    version: 1,
    grayRatio: 10,
    enabled: true,
  });
  console.log('  ✓ 灰度配置完成，10% 流量');

  console.log('\n--- Test 8: 离线回放 ---');
  const replayEvents: EventContext[] = [];
  for (let i = 0; i < 100; i++) {
    replayEvents.push(createReplayEvent());
  }
  replayEvents.push(
    createReplayEvent({ ip: '192.168.1.100', userId: 'user-black' })
  );

  const replayResult = await engine.replay(replayEvents, 'login-rules', 1);
  console.log(`  Replay Results:`);
  console.log(`    Total Events: ${replayResult.totalEvents}`);
  console.log(`    Hit Rate: ${((replayResult.hitCount / replayResult.totalEvents) * 100).toFixed(2)}%`);
  console.log(`    Block Count: ${replayResult.blockCount}`);
  console.log(`    Allow Count: ${replayResult.allowCount}`);
  console.log(`    Execution Time: ${replayResult.executionTimeMs}ms`);

  console.log('\n--- Engine Stats ---');
  const stats = engine.getStats();
  console.log(`  Total Decisions: ${stats.totalDecisions}`);
  console.log(`  Avg Execution Time: ${stats.averageExecutionTimeMs.toFixed(2)}ms`);
  console.log(`  P95 Execution Time: ${stats.p95ExecutionTimeMs}ms`);
  console.log(`  Actions:`, stats.decisionsByAction);

  console.log('\n=== Example Complete ===');
  await engine.stop();
}

export { createReplayEvent };

if (require.main === module) {
  main().catch(console.error);
}
