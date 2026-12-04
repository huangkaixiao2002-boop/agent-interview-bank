# Agent 面试题库

一个自用的 Agent / LLM 面试题库。一题一个 Markdown 文件，纯文本可检索、可版本化；附带一个静态刷题页，支持筛选、翻转背题、间隔重复复习和组卷。

**在线使用：** https://huangkaixiao2002-boop.github.io/agent-interview-bank/

## 怎么加题

**方式一：脚本生成模板（推荐）**

```bash
npm run new                                                    # 交互式
node scripts/new.mjs --dim rag --level 中级 --type 场景题 \
  --difficulty 3 --tags "切分,召回" --stem "题干……"            # 一行命令
```

会在 `questions/<维度>/` 下生成编号正确的模板文件。

**方式二：手写**

在 `questions/<维度>/` 下新建一个 `.md` 文件：

```markdown
---
id: rag-003
dimension: rag
level: 中级
difficulty: 3
type: 场景题
tags: [重排, cross-encoder]
created: 2026-12-04
review:
  ease: 2.5
  interval: 0
  due: ""
  reps: 0
  lapses: 0
---

## 题干
……

## 参考答案
……

## 我的理解
（写自己的话，比抄答案记得牢）

## 追问方向
- ……

## 红旗信号
- ……
```

字段说明：

| 字段 | 必填 | 取值 |
|---|---|---|
| `id` | 是 | 全局唯一，建议 `维度前缀-序号` |
| `dimension` | 是 | 见下表，需与所在目录一致 |
| `level` | 是 | `初级` / `中级` / `高级` |
| `difficulty` | 是 | 1~5 |
| `type` | 是 | `单选` / `多选` / `判断` / `场景题` / `系统设计` |
| `tags` | 否 | 字符串数组 |
| `review` | 否 | 复习状态，页面会自动更新并支持导出 |

### 维度

| 目录 | 展示名 |
|---|---|
| `llm-basics` | LLM 基础 |
| `prompt-engineering` | Prompt 工程 |
| `rag` | RAG |
| `agent-arch` | Agent 架构 |
| `tool-calling` | 工具调用 |
| `engineering` | 工程与稳定性 |
| `evaluation` | 评估与迭代 |
| `system-design` | 系统设计 |

新增维度：在 `scripts/build.mjs` 的 `DIMENSIONS` 里加一行，再建对应目录。

## 本地预览

```bash
npm run build      # 扫描 questions/ 并生成 docs/data/index.json
npm run dev        # http://localhost:4173
```

改完题刷新页面即可。

## 校验

```bash
npm run check
```

检查必填字段、id 重复、维度/职级/题型取值是否合法。`npm run build` 会顺带跑同样的校验，有错就中止构建。

## 部署

站点是纯静态的，直接用 **Pages 的 main 分支 /docs 目录**模式，不需要 Actions。

首次开启：仓库 **Settings → Pages → Build and deployment**
- Source 选 **Deploy from a branch**
- Branch 选 **main**，目录选 **/docs**
- 保存后约 1 分钟生效

之后的工作流：

```bash
npm run build                 # 改了题就重新生成 docs/data/index.json
git add -A && git commit -m "add: 新题"
git push
```

推送后 Pages 会自动重新发布。**注意**：`docs/data/index.json` 是构建产物，必须和题目一起提交，否则线上页面看不到新题。

## 复习进度的两种存法

- **默认**：存在浏览器 `localStorage`，按设备独立
- **跨设备**：用侧栏「导出复习进度」得到 JSON，在另一台设备「导入」；也可以把 `review` 字段写回 Markdown 文件提交到仓库

## 目录结构

```
questions/            题库，一题一文件
scripts/build.mjs     扫描 + 校验 + 生成索引
scripts/serve.mjs     本地预览服务
web/                  刷题页源码
docs/                 GitHub Pages 发布目录（构建产物在这里）
docs/data/index.json  构建产物
```

`web/` 是源码，`docs/` 是发布目录。改页面时改 `web/`，然后复制到 `docs/`。
