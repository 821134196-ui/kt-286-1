# 规则 DSL 指南

## 1. DSL 结构概览

### 1.1 规则 (Rule)

```json
{
  "id": "rule-001",
  "name": "IP黑名单拦截",
  "description": "命中IP黑名单直接拦截",
  "priority": 100,
  "enabled": true,
  "action": "BLOCK",
  "score": 100,
  "condition": { /* 条件定义 */ }
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | string | 规则唯一标识 |
| `name` | string | 规则名称 |
| `priority` | number | 优先级，数字越大越先执行 |
| `enabled` | boolean | 是否启用 |
| `action` | string | 命中后的决策动作 |
| `score` | number | 命中得分（用于评分卡） |
| `condition` | object | 规则条件 |

---

## 2. 条件类型详解

### 2.1 字段比较 (FIELD)

```json
{
  "type": "FIELD",
  "field": "amount",
  "operator": "GT",
  "value": 10000
}
```

**支持的操作符**:
- `EQ` / `NEQ` - 等于 / 不等于
- `GT` / `GTE` / `LT` / `LTE` - 大于 / 大于等于 / 小于 / 小于等于
- `IN` / `NOT_IN` - 在列表中 / 不在列表中
- `CONTAINS` / `NOT_CONTAINS` - 包含 / 不包含（字符串）
- `REGEX` - 正则匹配
- `IS_NULL` / `IS_NOT_NULL` - 空值判断

**示例**:
```json
// 手机号以 170 开头
{
  "type": "FIELD",
  "field": "phone",
  "operator": "REGEX",
  "value": "^170"
}

// 订单金额在 [100, 500, 1000] 列表中
{
  "type": "FIELD",
  "field": "amount",
  "operator": "IN",
  "value": [100, 500, 1000]
}

// 用户邮箱不为空
{
  "type": "FIELD",
  "field": "email",
  "operator": "IS_NOT_NULL"
}
```

### 2.2 名单匹配 (LIST)

```json
{
  "type": "LIST",
  "listType": "BLACK",
  "dimension": "IP",
  "field": "ip"
}
```

**listType 取值**: `BLACK` / `WHITE` / `GRAY`

**dimension 取值**: `PHONE` / `DEVICE` / `IP` / `ACCOUNT`

### 2.3 窗口指标 (METRIC)

```json
{
  "type": "METRIC",
  "metricKey": "login_failures",
  "aggregation": "COUNT",
  "windowSize": 5,
  "windowUnit": "MINUTE",
  "windowType": "SLIDING",
  "groupBy": ["userId"],
  "operator": "GT",
  "threshold": 5
}
```

**aggregation 取值**:
- `COUNT` - 计数
- `SUM` - 求和（需指定 `valueField`）
- `DISTINCT_COUNT` - 去重计数
- `MAX` / `MIN` / `AVG` - 最大/最小/平均

**windowType 取值**:
- `SLIDING` - 滑动窗口：`[now - windowSize, now]`
- `TUMBLING` - 滚动窗口：按固定大小对齐

**groupBy**: 按事件字段分组，如 `["userId", "ip"]`

### 2.4 布尔组合 (LOGIC)

```json
{
  "type": "LOGIC",
  "operator": "AND",
  "conditions": [
    { /* 条件 1 */ },
    { /* 条件 2 */ },
    { /* 条件 3 */ }
  ]
}
```

**operator 取值**: `AND` / `OR` / `NOT`

> `NOT` 只允许一个子条件

**示例 - 复杂组合**:
```json
{
  "type": "LOGIC",
  "operator": "AND",
  "conditions": [
    {
      "type": "FIELD",
      "field": "isNewDevice",
      "operator": "EQ",
      "value": true
    },
    {
      "type": "LOGIC",
      "operator": "OR",
      "conditions": [
        {
          "type": "METRIC",
          "metricKey": "unique_devices",
          "aggregation": "DISTINCT_COUNT",
          "windowSize": 24,
          "windowUnit": "HOUR",
          "windowType": "SLIDING",
          "groupBy": ["userId"],
          "operator": "GT",
          "threshold": 3
        },
        {
          "type": "METRIC",
          "metricKey": "login_failures",
          "aggregation": "COUNT",
          "windowSize": 1,
          "windowUnit": "HOUR",
          "windowType": "SLIDING",
          "groupBy": ["userId"],
          "operator": "GT",
          "threshold": 10
        }
      ]
    },
    {
      "type": "LOGIC",
      "operator": "NOT",
      "conditions": [
        {
          "type": "LIST",
          "listType": "WHITE",
          "dimension": "ACCOUNT",
          "field": "userId"
        }
      ]
    }
  ]
}
```

---

## 3. 完整规则集示例

### 3.1 登录风控规则集

```json
{
  "id": "login-rules",
  "name": "登录风控规则集",
  "version": 1,
  "shortCircuit": true,
  "defaultAction": "ALLOW",
  "scorecard": {
    "id": "login-scorecard",
    "name": "登录评分卡",
    "items": [
      { "ruleId": "rule-1", "weight": 1.0 },
      { "ruleId": "rule-2", "weight": 1.0 },
      { "ruleId": "rule-3", "weight": 0.8 },
      { "ruleId": "rule-4", "weight": 0.5 }
    ],
    "thresholds": [
      { "minScore": 0, "maxScore": 49, "action": "ALLOW" },
      { "minScore": 50, "maxScore": 79, "action": "CAPTCHA" },
      { "minScore": 80, "maxScore": 100, "action": "MANUAL_REVIEW" },
      { "minScore": 101, "maxScore": 9999, "action": "BLOCK" }
    ]
  },
  "rules": [
    {
      "id": "rule-1",
      "name": "白名单用户直接放行",
      "priority": 1000,
      "enabled": true,
      "action": "ALLOW",
      "score": 0,
      "condition": {
        "type": "LIST",
        "listType": "WHITE",
        "dimension": "ACCOUNT",
        "field": "userId"
      }
    },
    {
      "id": "rule-2",
      "name": "IP黑名单拦截",
      "priority": 100,
      "enabled": true,
      "action": "BLOCK",
      "score": 100,
      "condition": {
        "type": "LIST",
        "listType": "BLACK",
        "dimension": "IP",
        "field": "ip"
      }
    },
    {
      "id": "rule-3",
      "name": "5分钟内登录失败超过5次",
      "priority": 90,
      "enabled": true,
      "action": "CAPTCHA",
      "score": 50,
      "condition": {
        "type": "METRIC",
        "metricKey": "login_failures",
        "aggregation": "COUNT",
        "windowSize": 5,
        "windowUnit": "MINUTE",
        "windowType": "SLIDING",
        "groupBy": ["userId"],
        "operator": "GT",
        "threshold": 5
      }
    },
    {
      "id": "rule-4",
      "name": "24小时内多设备登录",
      "priority": 80,
      "enabled": true,
      "action": "MANUAL_REVIEW",
      "score": 30,
      "condition": {
        "type": "LOGIC",
        "operator": "AND",
        "conditions": [
          {
            "type": "FIELD",
            "field": "isNewDevice",
            "operator": "EQ",
            "value": true
          },
          {
            "type": "METRIC",
            "metricKey": "unique_devices",
            "aggregation": "DISTINCT_COUNT",
            "windowSize": 24,
            "windowUnit": "HOUR",
            "windowType": "SLIDING",
            "groupBy": ["userId"],
            "operator": "GT",
            "threshold": 3
          }
        ]
      }
    }
  ]
}
```

---

## 4. 决策优先级与短路逻辑

### 4.1 规则执行顺序

规则按 `priority` **从大到小**排序执行。上例中:
1. 先执行 `rule-1` (白名单，priority=1000)
2. 再执行 `rule-2` (IP黑名单，priority=100)
3. 再执行 `rule-3` (失败次数，priority=90)
4. 最后执行 `rule-4` (多设备，priority=80)

### 4.2 短路逻辑

当 `shortCircuit: true` 时，命中以下动作立即返回，不再执行后续规则:
- `BLOCK`
- `MANUAL_REVIEW`
- `CAPTCHA`

`ALLOW` 不会触发短路，因为可能有更高优先级的拦截规则需要执行。

---

## 5. 评分卡工作原理

### 5.1 得分计算

```
总分 = Σ(命中规则的得分 × 权重)
```

假设规则 3 和 规则 4 都命中:
```
总分 = 50 × 0.8 + 30 × 0.5 = 40 + 15 = 55
```

### 5.2 阈值匹配

```
55 落在 [50, 79] 区间 → 动作 = CAPTCHA
```

### 5.3 短路 vs 评分卡

- `shortCircuit: true` + 无 `scorecard`: 命中即返回对应动作
- `shortCircuit: true` + 有 `scorecard`: 命中拦截动作短路返回，否则执行完所有规则后按评分卡打分
- `shortCircuit: false`: 始终执行完所有规则，有评分卡则按评分卡动作返回，否则按最高优先级命中动作返回
