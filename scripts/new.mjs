#!/usr/bin/env node
/**
 * 加题模板生成器。
 *
 * 交互式：
 *   npm run new
 *
 * 命令行（CI / 快速加题）：
 *   node scripts/new.mjs --dim rag --level 中级 --type 场景题 --difficulty 3 \
 *                        --tags "切分,召回" --stem "题干……"
 *
 * 只生成模板，正文内容之后再编辑文件。
 */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { writeFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIMS = {
  1: 'llm-basics',
  2: 'prompt-engineering',
  3: 'rag',
  4: 'agent-arch',
  5: 'tool-calling',
  6: 'engineering',
  7: 'evaluation',
  8: 'system-design',
};
const DIM_NAMES = {
  'llm-basics': 'LLM 基础',
  'prompt-engineering': 'Prompt 工程',
  rag: 'RAG',
  'agent-arch': 'Agent 架构',
  'tool-calling': '工具调用',
  engineering: '工程与稳定性',
  evaluation: '评估与迭代',
  'system-design': '系统设计',
};
const LEVELS = ['初级', '中级', '高级'];
const TYPES = ['单选', '多选', '判断', '场景题', '系统设计'];

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const val = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    out[key] = val;
  }
  return out;
}

const ID_PREFIX = {
  'llm-basics': 'llm',
  'prompt-engineering': 'prompt',
  rag: 'rag',
  'agent-arch': 'agent',
  'tool-calling': 'tool',
  engineering: 'eng',
  evaluation: 'eval',
  'system-design': 'sys',
};

function buildFile({ dimension, level, type, difficulty, tags, stem, id }) {
  const tagList = tags.length ? `[${tags.join(', ')}]` : '[]';
  return `---
id: ${id}
dimension: ${dimension}
level: ${level}
difficulty: ${difficulty}
type: ${type}
tags: ${tagList}
created: ${new Date().toISOString().slice(0, 10)}
review:
  ease: 2.5
  interval: 0
  due: ""
  reps: 0
  lapses: 0
---

## 题干
${stem || '（在这里写题干）'}

## 参考答案
（在这里写参考答案）

## 我的理解
（用自己的话写一句，比抄答案记得牢）

## 追问方向
-

## 红旗信号
-
`;
}

async function nextId(dir, dimension) {
  const existing = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith('.md'));
  const prefix = ID_PREFIX[dimension] || dimension;
  let max = 0;
  for (const f of existing) {
    // 文件名可能是 001-chunking.md，也可能带 id 前缀
    const m = /^(\d+)/.exec(f) || /-(\d+)\.md$/.exec(f);
    if (m) max = Math.max(max, Number(m[1]));
    // 兜底：从文件内容里读 id 序号
    try {
      const text = await readFile(join(dir, f), 'utf8');
      const idm = /^id:\s*[\w-]+-(\d+)\s*$/m.exec(text);
      if (idm) max = Math.max(max, Number(idm[1]));
    } catch {}
  }
  const n = String(max + 1).padStart(3, '0');
  return { id: `${prefix}-${n}`, seq: n };
}

async function main() {
  const args = parseArgs(process.argv);
  let { dim: dimension, level, type, difficulty, tags, stem } = args;

  // 非交互模式：只校验必填
  if (dimension && !DIM_NAMES[dimension]) {
    console.error(`未知维度 "${dimension}"，可选: ${Object.keys(DIM_NAMES).join(', ')}`);
    process.exit(1);
  }

  if (!dimension) {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
      console.log('\n可用维度：');
      for (const [n, k] of Object.entries(DIMS)) console.log(`  ${n}. ${DIM_NAMES[k]} (${k})`);
      const dimNo = (await rl.question('选择维度编号 [1]: ')).trim() || '1';
      dimension = DIMS[dimNo] || DIMS['1'];

      const ask = async (q, def) => {
        const a = (await rl.question(`${q} [${def}]: `)).trim();
        return a || def;
      };
      level = await ask('职级 (初级/中级/高级)', '中级');
      type = await ask('题型 (单选/多选/判断/场景题/系统设计)', '场景题');
      difficulty = await ask('难度 1-5', '3');
      tags = await ask('标签（逗号分隔）', '');
      stem = await ask('题干（一句话）', '');
    } finally {
      rl.close();
    }
  }

  level = level || '中级';
  type = type || '场景题';
  difficulty = String(difficulty || '3');

  if (!LEVELS.includes(level)) {
    console.error(`level 必须是 ${LEVELS.join('/')}`);
    process.exit(1);
  }
  if (!TYPES.includes(type)) {
    console.error(`type 必须是 ${TYPES.join('/')}`);
    process.exit(1);
  }
  if (!(Number(difficulty) >= 1 && Number(difficulty) <= 5)) {
    console.error('difficulty 需在 1~5');
    process.exit(1);
  }

  const tagArr = String(tags || '')
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean);

  const dir = join(ROOT, 'questions', dimension);
  await mkdir(dir, { recursive: true });
  const { id, seq } = await nextId(dir, dimension);

  const file = join(dir, `${seq}-${id}.md`);
  await writeFile(
    file,
    buildFile({ dimension, level, type, difficulty, tags: tagArr, stem, id }),
    'utf8',
  );

  console.log(`\n✓ 已创建 ${file.replace(ROOT + '/', '')}`);
  console.log('  编辑完成后运行: npm run build\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
