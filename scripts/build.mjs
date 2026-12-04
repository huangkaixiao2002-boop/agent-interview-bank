#!/usr/bin/env node
/**
 * 扫描 questions/ 下所有 Markdown，解析 frontmatter 与正文，
 * 生成 site/data/index.json 供静态刷题页读取。
 *
 * 用法:
 *   node scripts/build.mjs          生成索引
 *   node scripts/build.mjs --check  只校验，不写文件（CI 用）
 */

import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUESTIONS_DIR = join(ROOT, 'questions');
const OUT_FILE = join(ROOT, 'docs', 'data', 'index.json');
const CHECK_ONLY = process.argv.includes('--check');

/** 能力维度：目录名 -> 展示名。新增维度只需在这里加一行。 */
const DIMENSIONS = {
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

const errors = [];
const warnings = [];

/* ---------- 极简 YAML frontmatter 解析（够用即可，不引依赖） ---------- */
function parseScalar(raw) {
  const s = raw.trim();
  if (s === '') return '';
  if (/^\[.*\]$/.test(s)) {
    return s
      .slice(1, -1)
      .split(',')
      .map((x) => unquote(x.trim()))
      .filter((x) => x !== '');
  }
  if (/^\d+$/.test(s)) return Number(s);
  if (/^\d*\.\d+$/.test(s)) return Number(s);
  if (s === 'true') return true;
  if (s === 'false') return false;
  return unquote(s);
}

function unquote(s) {
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1);
  }
  return s;
}

function parseFrontmatter(text, file) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) {
    errors.push(`${file}: 缺少 frontmatter（文件需以 --- 开头）`);
    return { data: {}, body: text };
  }
  const data = {};
  let currentKey = null;

  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const nested = /^\s+([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (nested && currentKey) {
      const [, k, v] = nested;
      if (typeof data[currentKey] !== 'object' || data[currentKey] === null) {
        data[currentKey] = {};
      }
      data[currentKey][k] = parseScalar(v);
      continue;
    }

    const top = /^([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (top) {
      const [, k, v] = top;
      currentKey = k;
      data[k] = v.trim() === '' ? {} : parseScalar(v);
    }
  }

  return { data, body: m[2] };
}

/** 正文按 ## 二级标题切成小节 */
function parseSections(body) {
  const sections = {};
  let current = null;
  const buffer = [];
  const flush = () => {
    if (current !== null) sections[current] = buffer.join('\n').trim();
    buffer.length = 0;
  };
  for (const line of body.split(/\r?\n/)) {
    const h = /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      flush();
      current = h[1].trim();
    } else if (current !== null) {
      buffer.push(line);
    }
  }
  flush();
  return sections;
}

/* ---------- 递归收集 md ---------- */
async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (entry.isFile() && entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

/* ---------- 校验 ---------- */
function validate(q, relPath) {
  const need = ['id', 'dimension', 'level', 'type', 'difficulty'];
  for (const k of need) {
    if (q[k] === undefined || q[k] === '') errors.push(`${relPath}: 缺少字段 ${k}`);
  }
  if (q.dimension && !DIMENSIONS[q.dimension]) {
    errors.push(
      `${relPath}: 未知维度 "${q.dimension}"，可选: ${Object.keys(DIMENSIONS).join(', ')}`,
    );
  }
  if (q.level && !LEVELS.includes(q.level)) {
    errors.push(`${relPath}: level 必须是 ${LEVELS.join('/')}`);
  }
  if (q.type && !TYPES.includes(q.type)) {
    errors.push(`${relPath}: type 必须是 ${TYPES.join('/')}`);
  }
  if (q.difficulty !== undefined && !(q.difficulty >= 1 && q.difficulty <= 5)) {
    errors.push(`${relPath}: difficulty 需在 1~5`);
  }
  // 目录与维度一致性
  const dirName = relPath.split('/')[1];
  if (dirName && DIMENSIONS[dirName] && q.dimension !== dirName) {
    warnings.push(`${relPath}: 文件在 ${dirName}/ 下但 dimension=${q.dimension}`);
  }
  if (!q.sections['题干']) errors.push(`${relPath}: 缺少 "## 题干" 小节`);
  if (!q.sections['参考答案']) warnings.push(`${relPath}: 建议补充 "## 参考答案"`);
}

/* ---------- 主流程 ---------- */
async function main() {
  if (!existsSync(QUESTIONS_DIR)) {
    console.error('找不到 questions/ 目录');
    process.exit(1);
  }

  const files = (await walk(QUESTIONS_DIR)).sort();
  const questions = [];
  const seenIds = new Map();

  for (const abs of files) {
    const rel = relative(ROOT, abs).replace(/\\/g, '/');
    const text = await readFile(abs, 'utf8');
    const { data, body } = parseFrontmatter(text, rel);
    const sections = parseSections(body);

    const q = {
      id: String(data.id ?? ''),
      dimension: String(data.dimension ?? ''),
      dimensionName: DIMENSIONS[data.dimension] ?? String(data.dimension ?? ''),
      level: String(data.level ?? ''),
      type: String(data.type ?? ''),
      difficulty: Number(data.difficulty ?? 3),
      tags: Array.isArray(data.tags) ? data.tags : [],
      created: String(data.created ?? ''),
      source: String(data.source ?? ''),
      review: {
        ease: Number(data.review?.ease ?? 2.5),
        interval: Number(data.review?.interval ?? 0),
        due: String(data.review?.due ?? ''),
        reps: Number(data.review?.reps ?? 0),
        lapses: Number(data.review?.lapses ?? 0),
      },
      path: rel,
      stem: sections['题干'] ?? '',
      answer: sections['参考答案'] ?? '',
      notes: sections['我的理解'] ?? sections['记忆钩子'] ?? '',
      followups: sections['追问方向'] ?? '',
      redFlags: sections['红旗信号'] ?? sections['常见错误'] ?? '',
      sections,
    };

    validate(q, rel);

    if (q.id) {
      if (seenIds.has(q.id)) {
        errors.push(`${rel}: id "${q.id}" 与 ${seenIds.get(q.id)} 重复`);
      } else {
        seenIds.set(q.id, rel);
      }
    }
    questions.push(q);
  }

  const stats = {
    total: questions.length,
    byDimension: Object.fromEntries(
      Object.entries(DIMENSIONS).map(([k, name]) => [
        k,
        { name, count: questions.filter((q) => q.dimension === k).length },
      ]),
    ),
    byLevel: Object.fromEntries(
      LEVELS.map((l) => [l, questions.filter((q) => q.level === l).length]),
    ),
  };

  const payload = {
    generatedAt: new Date().toISOString(),
    dimensions: DIMENSIONS,
    levels: LEVELS,
    types: TYPES,
    stats,
    questions,
  };

  for (const w of warnings) console.warn('⚠  ', w);
  for (const e of errors) console.error('✗  ', e);

  if (errors.length) {
    console.error(`\n构建失败：${errors.length} 个错误`);
    process.exit(1);
  }

  if (CHECK_ONLY) {
    console.log(`✓ 校验通过，共 ${questions.length} 题`);
    return;
  }

  await mkdir(dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`✓ 已生成 ${relative(ROOT, OUT_FILE)}：${questions.length} 题`);
  for (const [k, v] of Object.entries(stats.byDimension)) {
    if (v.count) console.log(`   ${v.name.padEnd(8, ' ')} ${v.count}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
