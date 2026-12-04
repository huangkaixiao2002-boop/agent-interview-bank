---
id: prompt-001
dimension: prompt-engineering
level: 中级
difficulty: 3
type: 场景题
tags: [结构化输出, JSON, 可靠性, 校验]
created: 2026-12-04
review:
  ease: 2.5
  interval: 0
  due: ""
  reps: 0
  lapses: 0
---

## 题干
你需要让模型稳定输出 JSON 供下游解析，但实测有 5% 的概率格式错乱。你会从哪几个层面加固？

## 参考答案
**按可靠性从高到低：**

1. **用 API 原生能力**：JSON mode / Structured Outputs（function schema 约束），从解码层面保证合法
2. **给 schema**：把字段、类型、枚举值、必填项明确写进 prompt 或 tool 定义，别只说"输出 JSON"
3. **减少自由文本**：不要在同一轮既让它解释又让它输出 JSON，拆成两步
4. **解析容错**：去掉 ```json 围栏、提取第一个 { 到最后一个 }、用宽松解析器
5. **失败重试**：带上次错误信息重问一次，通常能修复
6. **兜底**：解析失败进人工队列，不要静默丢弃

## 我的理解
记忆钩子：**约束 > 提示 > 容错 > 重试 > 兜底**，五层从强到弱。

## 追问方向
- Structured Outputs 和 JSON mode 的区别？
- 如果模型不支持原生 JSON，你怎么把错误率压到 1% 以下？
- 重试会不会放大延迟和成本？

## 红旗信号
- 只会说"在 prompt 里写清楚要 JSON"
- 没有兜底，解析失败直接崩
