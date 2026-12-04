/* Agent 面试题库 · 纯静态刷题页
 * 数据来源: ./data/index.json (由 scripts/build.mjs 生成)
 * 复习进度: localStorage, 可按 id 导出/导入与仓库里的 review 字段对齐
 */

const LS_KEY = 'aib.progress.v1';
const DAY = 86400000;

const state = {
  data: null,
  questions: [],
  byId: new Map(),
  mode: 'browse',
  filters: { dims: new Set(), levels: new Set(), types: new Set(), tags: new Set() },
  search: '',
  progress: loadProgress(),
  // 会话态
  flash: null, // { queue: [ids], idx, revealed }
  detailId: null,
};

/* ---------------- 进度存取 ---------------- */
function loadProgress() {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}');
  } catch {
    return {};
  }
}
function saveProgress() {
  localStorage.setItem(LS_KEY, JSON.stringify(state.progress));
}
function peekProg(id) {
  if (state.progress[id]) return state.progress[id];
  const r = state.byId.get(id)?.review || {};
  return {
    ease: r.ease ?? 2.5,
    interval: r.interval ?? 0,
    due: r.due || '',
    reps: r.reps ?? 0,
    lapses: r.lapses ?? 0,
    lastGrade: null,
  };
}
function progOf(id) {
  if (!state.progress[id]) {
    const q = state.byId.get(id);
    const r = q?.review || {};
    state.progress[id] = {
      ease: r.ease ?? 2.5,
      interval: r.interval ?? 0,
      due: r.due || '',
      reps: r.reps ?? 0,
      lapses: r.lapses ?? 0,
      lastGrade: null,
    };
  }
  return state.progress[id];
}
function isDue(p) {
  if (!p.due) return p.reps === 0;
  return new Date(p.due + 'T00:00:00').getTime() <= Date.now();
}

/* SM-2 简化版：四档自评 */
const GRADES = {
  again: { label: '不会', hint: '重来', q: 0 },
  hard: { label: '模糊', hint: '勉强想起', q: 3 },
  good: { label: '会', hint: '顺利答出', q: 4 },
  easy: { label: '很熟', hint: '脱口而出', q: 5 },
};

function schedule(id, gradeKey) {
  const p = progOf(id);
  const g = GRADES[gradeKey];
  const q = g.q;

  if (q < 3) {
    p.reps = 0;
    p.lapses += 1;
    p.interval = 0; // 今天再来
    p.ease = Math.max(1.3, p.ease - 0.2);
  } else {
    p.reps += 1;
    p.ease = Math.max(1.3, p.ease + (0.1 - (5 - q) * 0.08));
    if (p.reps === 1) p.interval = 1;
    else if (p.reps === 2) p.interval = q === 5 ? 4 : 3;
    else p.interval = Math.round(Math.max(1, p.interval * p.ease));
    if (q === 5) p.interval = Math.round(p.interval * 1.15);
  }

  const d = new Date();
  d.setDate(d.getDate() + (p.interval || 0));
  p.due = p.interval ? isoDate(d) : isoDate(new Date());
  p.lastGrade = gradeKey;
  saveProgress();
  return p;
}

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

/* ---------------- 工具 ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

/** 轻量 markdown：代码块、行内代码、加粗、列表换行 */
function md(src) {
  if (!src) return '';
  const parts = String(src).split(/```/);
  return parts
    .map((chunk, i) => {
      if (i % 2 === 1) return `<pre><code>${esc(chunk.replace(/^\w*\n/, ''))}</code></pre>`;
      let h = esc(chunk);
      h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
      h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      return h;
    })
    .join('');
}

/* ---------------- 筛选 ---------------- */
function applyFilters(list) {
  const { dims, levels, types, tags } = state.filters;
  const kw = state.search.trim().toLowerCase();
  return list.filter((q) => {
    if (dims.size && !dims.has(q.dimension)) return false;
    if (levels.size && !levels.has(q.level)) return false;
    if (types.size && !types.has(q.type)) return false;
    if (tags.size && !q.tags.some((t) => tags.has(t))) return false;
    if (kw) {
      const hay = `${q.stem} ${q.answer} ${q.tags.join(' ')} ${q.dimensionName}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

function filtered() {
  return applyFilters(state.questions);
}

/* ---------------- 渲染：侧栏筛选 ---------------- */
function renderFilters() {
  const dims = state.data.dimensions;
  const counts = state.data.stats.byDimension;

  $('#dimChips').innerHTML = Object.entries(dims)
    .map(
      ([k, name]) =>
        `<button class="chip ${state.filters.dims.has(k) ? 'on' : ''}" data-f="dims" data-v="${k}">${esc(
          name,
        )}<span class="n">${counts[k]?.count ?? 0}</span></button>`,
    )
    .join('');

  const byLevel = state.data.stats.byLevel;
  $('#levelChips').innerHTML = state.data.levels
    .map(
      (l) =>
        `<button class="chip ${state.filters.levels.has(l) ? 'on' : ''}" data-f="levels" data-v="${l}">${l}<span class="n">${
          byLevel[l] ?? 0
        }</span></button>`,
    )
    .join('');

  const typeCount = {};
  for (const q of state.questions) typeCount[q.type] = (typeCount[q.type] || 0) + 1;
  $('#typeChips').innerHTML = state.data.types
    .filter((t) => typeCount[t])
    .map(
      (t) =>
        `<button class="chip ${state.filters.types.has(t) ? 'on' : ''}" data-f="types" data-v="${t}">${t}<span class="n">${typeCount[t]}</span></button>`,
    )
    .join('');

  const tagCount = {};
  for (const q of state.questions) for (const t of q.tags) tagCount[t] = (tagCount[t] || 0) + 1;
  const topTags = Object.entries(tagCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24);
  $('#tagChips').innerHTML = topTags
    .map(
      ([t, n]) =>
        `<button class="chip ${state.filters.tags.has(t) ? 'on' : ''}" data-f="tags" data-v="${esc(t)}">${esc(t)}<span class="n">${n}</span></button>`,
    )
    .join('');

  $$('.chip').forEach((el) =>
    el.addEventListener('click', () => {
      const set = state.filters[el.dataset.f];
      const v = el.dataset.v;
      set.has(v) ? set.delete(v) : set.add(v);
      renderFilters();
      renderMain();
    }),
  );

  // 复习统计
  const due = state.questions.filter((q) => isDue(peekProg(q.id))).length;
  const fresh = state.questions.filter((q) => {
    const p = peekProg(q.id);
    return p.reps === 0 && !p.due;
  }).length;
  $('#dueCount').textContent = due;
  $('#newCount').textContent = fresh;
  $('#statLine').textContent = `${state.data.stats.total} 题 · ${Object.keys(state.data.dimensions).length} 个维度`;
}

/* ---------------- 渲染：题目卡片 ---------------- */
function cardHTML(q) {
  return `<article class="qcard" data-id="${esc(q.id)}">
    <div class="meta">
      <span class="badge dim">${esc(q.dimensionName)}</span>
      <span class="badge lv-${esc(q.level)}">${esc(q.level)}</span>
      <span class="badge">${esc(q.type)}</span>
      <span class="dots">${'●'.repeat(q.difficulty)}${'○'.repeat(5 - q.difficulty)}</span>
      ${q.tags.slice(0, 3).map((t) => `<span>#${esc(t)}</span>`).join(' ')}
    </div>
    <div class="stem">${esc(q.stem.split('\n')[0])}</div>
  </article>`;
}

function renderList(list) {
  $('#resultCount').textContent = `${list.length} 题`;
  if (!list.length) {
    $('#view').innerHTML = `<div class="empty">没有匹配的题目<br/><span class="small">换个筛选条件，或清除筛选</span></div>`;
    return;
  }
  $('#view').innerHTML = `<div class="qlist">${list.map(cardHTML).join('')}</div>`;
  $$('.qcard').forEach((el) =>
    el.addEventListener('click', () => openDetail(el.dataset.id)),
  );
}

/* ---------------- 详情 ---------------- */
function openDetail(id) {
  const q = state.byId.get(id);
  if (!q) return;
  state.detailId = id;
  state.mode = 'detail';
  const p = peekProg(id);
  $('#view').innerHTML = `<div class="flash">
    <div class="flash-top">
      <button class="btn ghost small" id="backToList">← 返回列表</button>
      <span class="muted small">${esc(q.id)} · ${esc(q.path)}</span>
    </div>
    <div class="card">
      <div class="meta">
        <span class="badge dim">${esc(q.dimensionName)}</span>
        <span class="badge lv-${esc(q.level)}">${esc(q.level)}</span>
        <span class="badge">${esc(q.type)}</span>
        <span class="dots">${'●'.repeat(q.difficulty)}${'○'.repeat(5 - q.difficulty)}</span>
      </div>
      <div class="stem">${md(q.stem)}</div>
      <div class="reveal-body">
        ${q.answer ? `<h3>参考答案</h3><div class="md">${md(q.answer)}</div>` : ''}
        ${q.notes ? `<h3>我的理解 / 记忆钩子</h3><div class="md">${md(q.notes)}</div>` : ''}
        ${q.followups ? `<h3>追问方向</h3><div class="md">${md(q.followups)}</div>` : ''}
        ${q.redFlags ? `<h3>红旗信号</h3><div class="md">${md(q.redFlags)}</div>` : ''}
      </div>
      <div class="rating">
        ${Object.entries(GRADES)
          .map(
            ([k, g]) =>
              `<button class="${k}" data-grade="${k}">${g.label}<span class="hint">${g.hint}</span></button>`,
          )
          .join('')}
      </div>
      <p class="small muted" style="margin:12px 0 0">
        当前进度：复习 ${p.reps} 次 · 间隔 ${p.interval} 天 · 下次 ${esc(p.due || '未安排')} · 遗忘 ${p.lapses} 次
      </p>
    </div>
  </div>`;

  $('#backToList').addEventListener('click', () => {
    state.mode = 'browse';
    renderMain();
  });
  $$('.rating button').forEach((b) =>
    b.addEventListener('click', () => {
      const p2 = schedule(id, b.dataset.grade);
      toast(`已记录：${GRADES[b.dataset.grade].label} · 下次 ${p2.due}`);
      renderFilters();
      openDetail(id);
    }),
  );
}

/* ---------------- 复习模式 ---------------- */
function startReview() {
  const due = state.questions
    .filter((q) => isDue(peekProg(q.id)))
    .sort((a, b) => {
      const pa = peekProg(a.id);
      const pb = peekProg(b.id);
      return (pa.due || '').localeCompare(pb.due || '');
    });
  if (!due.length) {
    toast('今天没有待复习的题目 🎉');
    return;
  }
  state.mode = 'review';
  state.flash = { queue: due.map((q) => q.id), idx: 0, revealed: false, total: due.length };
  renderFlash();
}

function renderFlash() {
  const f = state.flash;
  if (!f || f.idx >= f.queue.length) {
    $('#view').innerHTML = `<div class="flash"><div class="card" style="text-align:center">
      <h2 style="margin:8px 0">本轮复习完成 🎉</h2>
      <p class="muted">共 ${f?.total ?? 0} 题，进度已保存到本地。</p>
      <button class="btn primary" id="againReview">再来一轮</button>
      <button class="btn ghost" id="backBrowse">回题库</button>
    </div></div>`;
    $('#againReview')?.addEventListener('click', startReview);
    $('#backBrowse')?.addEventListener('click', () => {
      state.mode = 'browse';
      renderMain();
    });
    renderFilters();
    return;
  }

  const id = f.queue[f.idx];
  const q = state.byId.get(id);
  const pct = Math.round((f.idx / f.queue.length) * 100);

  $('#view').innerHTML = `<div class="flash">
    <div class="flash-top">
      <span>${f.idx + 1} / ${f.queue.length}</span>
      <span class="muted small">${esc(q.dimensionName)} · ${esc(q.level)} · ${esc(q.type)}</span>
    </div>
    <div class="progress"><i style="width:${pct}%"></i></div>
    <div class="card">
      <div class="meta">
        <span class="badge dim">${esc(q.dimensionName)}</span>
        <span class="badge lv-${esc(q.level)}">${esc(q.level)}</span>
        <span class="dots">${'●'.repeat(q.difficulty)}${'○'.repeat(5 - q.difficulty)}</span>
      </div>
      <div class="stem">${md(q.stem)}</div>
      ${f.revealed ? revealHTML(q) : ''}
      ${
        f.revealed
          ? `<div class="rating">${Object.entries(GRADES)
              .map(
                ([k, g]) =>
                  `<button class="${k}" data-grade="${k}">${g.label}<span class="hint">${g.hint}</span></button>`,
              )
              .join('')}</div>`
          : `<div style="margin-top:24px"><button class="btn primary block" id="reveal">显示答案（空格）</button></div>`
      }
    </div>
  </div>`;

  if (f.revealed) {
    $$('.rating button').forEach((b) =>
      b.addEventListener('click', () => {
        schedule(id, b.dataset.grade);
        f.idx += 1;
        f.revealed = false;
        renderFilters();
        renderFlash();
      }),
    );
  } else {
    $('#reveal').addEventListener('click', () => {
      f.revealed = true;
      renderFlash();
    });
  }
}

function revealHTML(q) {
  return `<div class="reveal-body">
    ${q.answer ? `<h3>参考答案</h3><div class="md">${md(q.answer)}</div>` : ''}
    ${q.notes ? `<h3>我的理解 / 记忆钩子</h3><div class="md">${md(q.notes)}</div>` : ''}
    ${q.followups ? `<h3>追问方向</h3><div class="md">${md(q.followups)}</div>` : ''}
    ${q.redFlags ? `<h3>红旗信号</h3><div class="md">${md(q.redFlags)}</div>` : ''}
  </div>`;
}

/* ---------------- 组卷 ---------------- */
function renderExam() {
  const dims = state.data.dimensions;
  $('#view').innerHTML = `<div class="exam-setup">
    <h2 style="margin-top:0">组一套模拟面试</h2>
    <p class="muted small">按维度和职级随机抽题，生成一份可以照着问的提纲。</p>

    <div class="field">
      <label>题目数量</label>
      <input type="number" id="examCount" value="8" min="1" max="40" />
    </div>

    <div class="field">
      <label>维度（不选则全部）</label>
      <div class="chips" id="examDims">
        ${Object.entries(dims)
          .map(([k, name]) => `<button class="chip" data-v="${k}">${esc(name)}</button>`)
          .join('')}
      </div>
    </div>

    <div class="field">
      <label>职级（不选则全部）</label>
      <div class="chips" id="examLevels">
        ${state.data.levels.map((l) => `<button class="chip" data-v="${l}">${l}</button>`).join('')}
      </div>
    </div>

    <button class="btn primary" id="genExam">生成提纲</button>
  </div>`;

  const sel = { dims: new Set(), levels: new Set() };
  $$('#examDims .chip').forEach((el) =>
    el.addEventListener('click', () => {
      const v = el.dataset.v;
      sel.dims.has(v) ? sel.dims.delete(v) : sel.dims.add(v);
      el.classList.toggle('on');
    }),
  );
  $$('#examLevels .chip').forEach((el) =>
    el.addEventListener('click', () => {
      const v = el.dataset.v;
      sel.levels.has(v) ? sel.levels.delete(v) : sel.levels.add(v);
      el.classList.toggle('on');
    }),
  );

  $('#genExam').addEventListener('click', () => {
    const n = Math.max(1, Math.min(40, Number($('#examCount').value) || 8));
    let pool = state.questions.filter(
      (q) =>
        (!sel.dims.size || sel.dims.has(q.dimension)) &&
        (!sel.levels.size || sel.levels.has(q.level)),
    );
    if (!pool.length) return toast('这个条件下没有题目');
    pool = shuffle(pool).slice(0, n);
    pool.sort((a, b) => a.dimension.localeCompare(b.dimension));
    renderExamSheet(pool, n);
  });
}

function renderExamSheet(list, want) {
  const items = list
    .map(
      (q, i) => `<div style="margin:22px 0 0;padding-top:18px;border-top:1px solid var(--border)">
      <div class="meta" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;font-size:11.5px">
        <span class="badge dim">${esc(q.dimensionName)}</span>
        <span class="badge lv-${esc(q.level)}">${esc(q.level)}</span>
        <span class="badge">${esc(q.type)}</span>
        <span class="dots">${'●'.repeat(q.difficulty)}${'○'.repeat(5 - q.difficulty)}</span>
      </div>
      <div style="font-weight:600;margin-bottom:6px">${i + 1}. ${esc(q.stem.split('\n')[0])}</div>
      <div class="md small muted" style="white-space:pre-wrap">${md(q.answer || '')}</div>
      ${q.followups ? `<div class="small" style="margin-top:8px"><strong>追问：</strong>${esc(q.followups.split('\n')[0])}</div>` : ''}
    </div>`,
    )
    .join('');

  $('#view').innerHTML = `<div class="flash">
    <div class="flash-top">
      <button class="btn ghost small" id="examBack">← 重新设置</button>
      <span class="muted small">${list.length} 题 · 生成于 ${new Date().toLocaleString('zh-CN')}</span>
    </div>
    <div class="card">
      <h2 style="margin:0 0 4px">模拟面试提纲</h2>
      <p class="muted small" style="margin:0">建议顺序：基础筛查 → 场景深挖 → 系统设计</p>
      ${items}
    </div>
    <div style="margin-top:14px;display:flex;gap:8px">
      <button class="btn" id="copyExam">复制为 Markdown</button>
      <button class="btn ghost" id="regenExam">换一套</button>
    </div>
  </div>`;

  $('#examBack').addEventListener('click', renderExam);
  $('#regenExam').addEventListener('click', () => renderExam());
  $('#copyExam').addEventListener('click', () => {
    const mdText = list
      .map(
        (q, i) =>
          `## ${i + 1}. ${q.stem.split('\n')[0]}\n\n> ${q.dimensionName} · ${q.level} · ${q.type}\n\n${q.answer}\n${
            q.followups ? `\n**追问：** ${q.followups}` : ''
          }`,
      )
      .join('\n\n---\n\n');
    navigator.clipboard.writeText(`# 模拟面试提纲\n\n${mdText}`).then(
      () => toast('已复制到剪贴板'),
      () => toast('复制失败，请手动选择'),
    );
  });
}

function shuffle(a) {
  const arr = [...a];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ---------------- 主渲染 ---------------- */
function renderMain() {
  if (state.mode === 'detail' && state.detailId) return openDetail(state.detailId);
  if (state.mode === 'review' && state.flash) return renderFlash();
  if (state.mode === 'exam') return renderExam();
  renderList(filtered());
}

/* ---------------- 事件绑定 ---------------- */
function bindUI() {
  $$('.tab').forEach((t) =>
    t.addEventListener('click', () => {
      $$('.tab').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      const m = t.dataset.mode;
      state.mode = m;
      state.flash = null;
      state.detailId = null;
      if (m === 'review') {
        renderMain();
        $('#reviewBox').scrollIntoView({ block: 'nearest' });
      } else {
        renderMain();
      }
    }),
  );

  let t;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.search = e.target.value;
      if (state.mode !== 'browse') {
        state.mode = 'browse';
        $$('.tab').forEach((x) => x.classList.toggle('active', x.dataset.mode === 'browse'));
      }
      renderMain();
    }, 160);
  });

  $('#clearFilters').addEventListener('click', () => {
    state.filters = { dims: new Set(), levels: new Set(), types: new Set(), tags: new Set() };
    state.search = '';
    $('#search').value = '';
    renderFilters();
    renderMain();
  });

  $('#startReview').addEventListener('click', () => {
    $$('.tab').forEach((x) => x.classList.toggle('active', x.dataset.mode === 'review'));
    startReview();
  });

  $('#exportProgress').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.progress, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `progress-${isoDate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast('已导出复习进度');
  });

  $('#importProgress').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const obj = JSON.parse(await file.text());
      state.progress = { ...state.progress, ...obj };
      saveProgress();
      renderFilters();
      renderMain();
      toast('已导入复习进度');
    } catch {
      toast('文件格式不对');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (state.mode === 'review' && state.flash) {
      if (e.code === 'Space' && !state.flash.revealed) {
        e.preventDefault();
        state.flash.revealed = true;
        renderFlash();
      }
      if (state.flash.revealed) {
        const map = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };
        if (map[e.key]) {
          schedule(state.flash.queue[state.flash.idx], map[e.key]);
          state.flash.idx += 1;
          state.flash.revealed = false;
          renderFilters();
          renderFlash();
        }
      }
    }
  });
}

/* ---------------- 启动 ---------------- */
async function init() {
  try {
    const res = await fetch('./data/index.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    state.data = await res.json();
  } catch (err) {
    $('#view').innerHTML = `<div class="empty">没有找到题目索引<br/>
      <span class="small">先在仓库根目录运行 <code>npm run build</code> 生成 site/data/index.json</span></div>`;
    return;
  }
  state.questions = state.data.questions;
  state.byId = new Map(state.questions.map((q) => [q.id, q]));

  renderFilters();
  bindUI();
  renderMain();
}

init();
