---
id: llm-001
dimension: llm-basics
level: 中级
difficulty: 3
type: 场景题
tags: [Transformer, 注意力机制, 长上下文, 性能]
created: 2026-12-04
review:
  ease: 2.5
  interval: 0
  due: ""
  reps: 0
  lapses: 0
---

## 题干
Transformer 的注意力计算是 O(n²) 复杂度。当上下文从 8K 扩到 128K 时，实际会遇到哪些瓶颈？业界是怎么解决的？

## 参考答案
**瓶颈三层：**

1. **显存**：注意力矩阵 n×n，128K 时单头就是 160 亿个元素；KV Cache 随序列线性增长，推理时显存吃满
2. **算力**：计算量随 n² 增长，首 token 延迟明显上升
3. **效果**：训练时见过的长度有限，直接拉长会出现"中间遗忘"（lost in the middle）

**解决思路：**

- 稀疏/滑窗注意力（Longformer、BigBird）：只算局部 + 少量全局
- FlashAttention：不改数学，靠分块和 IO 优化把显存从 O(n²) 降到 O(n)
- KV Cache 压缩：GQA/MQA 减少 KV 头数，或量化 KV
- 位置编码外推：RoPE 的 NTK 插值、YaRN
- 检索增强：与其硬塞 128K，不如 RAG 只取相关的几段

## 我的理解
一句话记忆：**显存看 KV Cache，速度看 n²，效果看训练分布**。三者是不同问题，别混着答。

## 追问方向
- FlashAttention 为什么不改变计算复杂度却更快？
- GQA 相比 MQA 的取舍是什么？
- 长上下文和 RAG，你会怎么选？

## 红旗信号
- 只答"用更长的上下文窗口"就算解决
- 说不出 KV Cache 和注意力矩阵的区别
