# 扩展点说明文档

## 1. DSL 执行模型详解

### 1.1 执行流程

```
JSON Rule DSL
      │
      ▼
┌─────────────┐
│ DSLParser   │  ── 语法校验 ── 错误抛出
│ (解析器)    │
└──────┬──────┘
       │ 生成
       ▼
┌─────────────────────────────────┐
│  AST (Abstract Syntax Tree)     │
│  - ConditionASTNode             │
│    ├─ OperatorASTNode           │
│    │  ├─ FieldASTNode           │
│    │  └─ ValueASTNode           │
│    ├─ ListLookupASTNode         │
│    ├─ MetricLookupASTNode       │
│    └─ LogicASTNode              │
│       (AND/OR/NOT) 递归嵌套      │
└────────────────┬────────────────┘
                 │ 遍历
                 ▼
┌─────────────────────────────────┐
│   DSLEvaluator                  │
│   ┌─────────────────────────┐   │
│   │ ConditionEvaluatorReg. │   │
│   │  - FieldEvaluator      │   │
│   │  - ListEvaluator       │   │
│   │  - MetricEvaluator     │   │
│   │  - LogicEvaluator      │   │
│   └───────────┬─────────────┘   │
│               │                 │
│   ┌───────────▼─────────────┐   │
│   │  OperatorRegistry       │   │
│   │  - ComparisonOps        │   │
│   │  - ContainmentOps       │   │
│   │  - RegexOp              │   │
│   │  - NullCheckOps         │   │
│   └─────────────────────────┘   │
└────────────────┬────────────────┘
                 │
                 ▼
        { hit: boolean, detail: HitDetail }
```

### 1.2 递归求值机制

`LogicConditionEvaluator` 通过 `nestedEvaluator` 回调实现递归:

```typescript
// 在 registry.ts 中注入递归能力
const fullDeps: ConditionEvaluatorDeps = {
  ...deps,
  nestedEvaluator: {
    evaluate: (subCondition, subContext) =>
      this.evaluate(subCondition, subContext, deps),
  },
};
```

这使得逻辑条件可以无限嵌套，支持复杂布尔表达式。

---

## 2. 窗口指标一致性保证

### 2.1 时间分桶机制

```
时间轴: ──┬───┬───┬───┬───┬───┬───┬───►
          │ 1s│ 1s│ 1s│ 1s│ 1s│ 1s│  (bucketSizeMs = 1000)
          └───┴───┴───┴───┴───┴───┘
                    ↑     ↑
                    └─────┘
                窗口大小: 3秒 = 3个桶
```

**一致性要点**:

1. **写入时原子性**: 每个事件只写入一个桶，无并发冲突
2. **读取时边界对齐**:
   ```typescript
   // 滑动窗口
   const start = now - windowSize;  // 精确到毫秒
   return buckets.filter(b => b.start >= start && b.start < now);
   ```
3. **预聚合**: 每个桶内预先计算 count/sum/max/min，避免遍历原始值
4. **去重计数**: 使用 `Set<string>` 存储去重值，跨桶合并时取并集

### 2.2 并发安全

- 单节点部署: 内存操作天然线程安全（Node.js 单线程）
- 多节点部署: 需要替换为 Redis / ClickHouse 等共享存储，使用原子操作

---

## 3. 扩展点：新增一类指标

### 3.1 步骤说明

**场景**: 新增 `PERCENTILE_95` (95百分位数) 指标类型

#### 步骤 1: 在 constants.ts 中新增枚举

```typescript
// packages/common/src/constants.ts
export enum MetricAggregation {
  // ... 现有类型
  PERCENTILE_95 = 'PERCENTILE_95',
}
```

#### 步骤 2: 实现 AggregationHandler

```typescript
// packages/metrics/src/aggregator.ts
class Percentile95Aggregator implements AggregationHandler {
  canHandle(aggregation: string): boolean {
    return aggregation === MetricAggregation.PERCENTILE_95;
  }

  aggregate(buckets: WindowBucket[]): number {
    const allValues: number[] = [];
    for (const bucket of buckets) {
      allValues.push(...bucket.values);
    }
    if (allValues.length === 0) return 0;
    
    allValues.sort((a, b) => a - b);
    const index = Math.ceil(allValues.length * 0.95) - 1;
    return allValues[index];
  }
}
```

#### 步骤 3: 注册到 AggregationRegistry

```typescript
// 在 createDefaultAggregationRegistry() 中添加
registry.register(new Percentile95Aggregator());
```

#### 步骤 4: 在 WindowBucket 中增加所需字段（如需要）

```typescript
// 对于百分位数，需要保留原始 values 数组
// 现有 WindowBucket 已包含 values: number[]，无需修改
```

---

## 4. 扩展点：新增一种动作

### 4.1 步骤说明

**场景**: 新增 `REDIRECT_TO_MFA` (跳转到多因素认证) 决策动作

#### 步骤 1: 在 constants.ts 中新增枚举

```typescript
// packages/common/src/constants.ts
export enum DecisionAction {
  // ... 现有动作
  REDIRECT_TO_MFA = 'REDIRECT_TO_MFA',
}
```

#### 步骤 2: 在决策流中更新短路判断（如需要）

```typescript
// packages/decision-flow/src/decision-flow.ts
private shouldShortCircuit(action: DecisionAction): boolean {
  return (
    action === DecisionAction.BLOCK ||
    action === DecisionAction.MANUAL_REVIEW ||
    action === DecisionAction.CAPTCHA ||
    action === DecisionAction.REDIRECT_TO_MFA  // 新增
  );
}
```

#### 步骤 3: 更新动作优先级排序

```typescript
// packages/decision-flow/src/decision-flow.ts
const actionPriority: DecisionAction[] = [
  DecisionAction.BLOCK,
  DecisionAction.MANUAL_REVIEW,
  DecisionAction.CAPTCHA,
  DecisionAction.REDIRECT_TO_MFA,  // 新增，在 CAPTCHA 和 ALLOW 之间
  DecisionAction.ALLOW,
];
```

#### 步骤 4: 在审计解释中新增描述

```typescript
// packages/audit/src/explanation-generator.ts
// 如果需要针对该动作做特殊解释
```

---

## 5. 扩展点：新增一种条件类型

### 5.1 步骤说明

**场景**: 新增 `GEO_CONDITION` (地理位置条件，如 IP 归属地判断)

#### 步骤 1: 新增条件类型枚举

```typescript
// packages/common/src/constants.ts
export enum RuleConditionType {
  // ... 现有类型
  GEO = 'GEO',
}
```

#### 步骤 2: 新增条件类型定义

```typescript
// packages/common/src/types.ts
export interface GeoCondition {
  type: RuleConditionType.GEO;
  ipField: string;
  allowedCountries: string[];
  operator: Operator.IN | Operator.NOT_IN;
}

export type RuleCondition =
  | FieldCondition
  | ListCondition
  | MetricCondition
  | LogicCondition
  | GeoCondition;  // 新增
```

#### 步骤 3: 实现 ConditionEvaluator

```typescript
// packages/dsl/src/condition-evaluators/geo.ts
export class GeoConditionEvaluator implements ConditionEvaluator {
  constructor(private geoIpService: GeoIpService) {}

  canEvaluate(condition: RuleCondition): boolean {
    return condition.type === RuleConditionType.GEO;
  }

  async evaluate(condition, context, deps) {
    if (condition.type !== RuleConditionType.GEO) {
      throw new Error('Invalid condition type');
    }

    const ip = deps.getFieldValue(context, condition.ipField) as string;
    const country = await this.geoIpService.lookupCountry(ip);
    const hit = condition.operator === Operator.IN
      ? condition.allowedCountries.includes(country)
      : !condition.allowedCountries.includes(country);

    return {
      hit,
      detail: {
        conditionType: RuleConditionType.GEO,
        actualValue: country,
        expectedValue: condition.allowedCountries,
        operator: condition.operator,
      },
    };
  }
}
```

#### 步骤 4: 注册到 EvaluatorRegistry

```typescript
// 在 createDefaultEvaluatorRegistry() 中添加
registry.register(new GeoConditionEvaluator(geoIpService));
```

#### 步骤 5: 在 AST 构建中新增支持（如需要）

```typescript
// packages/dsl/src/ast.ts
// 在 buildConditionAST() 中新增 GEO 类型的 case
```

---

## 6. 扩展点：替换存储实现

### 6.1 替换名单存储为 Redis

```typescript
class RedisListStore implements IListStore {
  constructor(private redisClient: Redis) {}

  async add(item: Omit<ListItem, 'id' | 'createdAt'>): Promise<ListItem> {
    // 使用 Redis Hash / Set 实现
    const key = `list:${item.listType}:${item.dimension}`;
    await this.redisClient.sadd(key, item.value);
    // ... 保存元数据
  }

  async findOne(listType, dimension, value): Promise<ListItem | null> {
    const key = `list:${listType}:${dimension}`;
    const exists = await this.redisClient.sismember(key, value);
    return exists ? { /* 构造 ListItem */ } : null;
  }

  // ... 实现其他接口方法
}

// 使用时注入
const listService = createListService(new RedisListStore(redis));
```

### 6.2 替换指标存储为 ClickHouse

```typescript
class ClickHouseMetricsStore implements IMetricsStore {
  // 实现 IMetricsStore 接口
  // 使用 ClickHouse 的时间序列能力做窗口聚合
}
```

---

## 7. 扩展点：新增执行钩子

```typescript
// 示例: 新增 Prometheus 指标收集钩子
const metricsHook: ExecutionHook = {
  afterDecision: async (ctx, result) => {
    counter.inc({ action: result.action });
    histogram.observe(result.executionTimeMs / 1000);
  },
};

decisionFlow.addHook(metricsHook);
```

---

## 8. 总结：扩展点清单

| 扩展类型 | 接口/基类 | 注册位置 |
|---------|----------|---------|
| 操作符 | `OperatorHandler` | `OperatorRegistry.register()` |
| 聚合函数 | `AggregationHandler` | `AggregationRegistry.register()` |
| 条件类型 | `ConditionEvaluator` | `ConditionEvaluatorRegistry.register()` |
| 名单存储 | `IListStore` | `ListService` 构造函数注入 |
| 指标存储 | `IMetricsStore` | `DSLEvaluator` deps 注入 |
| 审计存储 | `IAuditStore` | `AuditLogger` 构造函数注入 |
| 执行钩子 | `ExecutionHook` | `DecisionFlow.addHook()` |
| 决策动作 | - | `DecisionAction` 枚举 + 优先级排序 |
