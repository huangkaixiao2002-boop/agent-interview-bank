---
id: agent-001
dimension: agent-arch
level: 高级
difficulty: 4
type: 场景题
tags: [ReAct, Plan-and-Execute, 架构选型]
created: 2026-12-04
review:
  ease: 2.5
  interval: 0
  due: ""
  reps: 0
  lapses: 0
---

## 题干
ReAct 和 Plan-and-Execute 两种 agent 架构，分别适合什么任务？如果让你做一个"自动处理客服工单"的 agent，你选哪个，为什么？

## 参考答案
**ReAct（边想边做）：**
- 每步：Thought → Action → Observation 循环
- 优点：灵活，能根据中间结果调整
- 缺点：长任务容易跑偏、步骤多时成本高、难回溯

**Plan-and-Execute（先规划再执行）：**
- 先产出完整计划，再逐步执行，可按需重规划
- 优点：全局视野、可并行、可人工审核计划
- 缺点：计划质量依赖首轮理解，环境变化时要重规划

**客服工单场景：** 通常是**混合**
- 用 Plan 先分类工单、拆解需要的动作（查订单、查政策、退款、回复）
- 每个子步骤内部用 ReAct 灵活调用工具
- 关键动作（退款）前设人工确认
- 加一个重规划触发：工具返回异常时回到规划层

## 我的理解
**任务确定性高、步骤长 → Plan；环境不确定、需要试探 → ReAct；生产系统大多两者嵌套。**

## 追问方向
- 怎么防止 agent 陷入死循环？
- 计划执行到一半环境变了怎么办？
- 多 agent 协作相比单 agent 加规划，优势在哪？

## 红旗信号
- 只会背定义，说不出取舍
- 认为 Plan-and-Execute 一定比 ReAct 好
