---
id: llm-002
dimension: llm-basics
level: 初级
difficulty: 1
type: 单选
tags: [采样, 温度, 解码]
created: 2026-12-04
review:
  ease: 2.5
  interval: 0
  due: ""
  reps: 0
  lapses: 0
---

## 题干
temperature 设为 0 时，模型输出最接近下面哪种行为？

A. 每次随机挑一个高概率 token
B. 近似贪心解码，几乎确定性地选最高概率 token
C. 关闭模型的部分参数
D. 提升输出长度

## 参考答案
**B**。temperature 是在 softmax 前对 logits 做缩放，T→0 时分布趋于 one-hot，等价于 argmax（贪心）。实际实现里 T=0 常被特判为直接取 argmax。

注意：即使 T=0，由于浮点误差和批处理差异，也不保证 100% 可复现。

## 追问方向
- top_p 和 temperature 有什么区别？同时设置会怎样？
- 为什么 T=0 也可能不完全可复现？

## 红旗信号
- 认为 temperature 控制"创造力"这类含糊说法到此为止
