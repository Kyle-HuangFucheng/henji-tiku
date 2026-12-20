// ---------- 在线答题：一题一页，选择题点选项，其余题手写（Apple Pencil）、拍照或打字；交卷后选择题自动判，其余豆包批改 ----------
'use strict';

const QZ_IC = {
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16l-1 4z"/><path d="M14 6l3 3"/>',
  eraser: '<path d="M8 20h12"/><path d="M5.5 14.5l8-8a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H8.5z"/><path d="M9 11l5 5"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>',
  kbd: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>',
  longer: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
};
const qic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${QZ_IC[n]}</svg>`;
const INK_COLORS = { k: ['', '#1F1E1D'], b: ['', '#2F6DB5'], r: ['', '#C4472B'] };
const isChoice = q => (q.type === '单选' || q.type === '多选') && Object.keys(q.options || {}).length > 0;
const hasAns = (a, q) => !!(a && (q && isChoice(q) ? a.choice : (a.choice || (a.text || '').trim() || (a.images || []).length || a.ink)));
const fmtSec = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };

// ---------- 列表 ----------
async function quizListHTML() {
  const r = await api('/api/quiz');
  const rows = r.quizzes.map(z => {
    const pct = z.n ? Math.round(z.score / z.n * 100) : 0;
    return `<div class="qz-row card"><div class="qz-row-main"><a class="qz-row-t" href="#/quiz/${z.id}">${esc(z.title)}</a>
      <div class="tag">${z.n} 题 · ${esc(z.types.join(' / '))} · ${esc((z.finished || z.created).slice(5, 16).replace('T', ' '))}</div></div>
      ${z.status === 'done' ? `<div class="qz-score"><b>${+z.score.toFixed(1)}</b>/${z.n}<span class="tag">${pct}%</span></div>` : `<div class="qz-prog"><i style="width:${z.n ? z.answered / z.n * 100 : 0}%"></i></div><span class="tag">已答 ${z.answered}/${z.n}</span>`}
      <a class="btn sm ${z.status === 'done' ? '' : 'primary'}" href="#/quiz/${z.id}">${z.status === 'done' ? '看批改' : '继续答题'}</a>
      <button class="icon-btn" data-act="qz-del" data-v="${z.id}" title="删除">${ic('trash')}</button></div>`;
  }).join('');
  return `<div class="wrap narrow">
    <div class="page-head"><div><div class="eyebrow">点选项、手写、拍照都能交卷，交卷后自动批改并记进学习记录</div><h1 class="title">在线答题</h1></div>
      <div class="row"><a class="btn sm" href="#/basket">${ic('basket')}从练习篮出一套</a></div></div>
    ${rows || `<div class="empty card"><span class="hand">还没有答过卷</span>在练习篮里点「在线答题」，或者让豆包推荐几道题后点「在线做这几题」。</div>`}
  </div>`;
}

// ---------- 答题页 ----------
function quizShellHTML(d) {
  return `<div class="wrap qz" id="qz">
    <div class="qz-top">
      <a class="btn sm ghost" href="#/quiz">←</a>
      <div class="qz-title"><div class="eyebrow">在线答题</div><div class="qz-t">${esc(d.title)}</div></div>
      <span class="spacer"></span>
      <span class="qz-timer" title="总用时">${qic('clock')}<b id="qz-time">0:00</b></span>
      <button class="btn accent" data-act="qz-submit">交卷</button>
    </div>
    <div class="qz-dots" id="qz-dots"></div>
    <div id="qz-stage"></div>
    <div class="qz-nav"><button class="btn" data-act="qz-prev">← 上一题</button><span class="spacer"></span><span class="tag" id="qz-count"></span><span class="spacer"></span><button class="btn primary" data-act="qz-next">下一题 →</button></div>
  </div>`;
}
function quizDots() {
  const z = S.quiz, d = z.d;
  $('#qz-dots').innerHTML = d.qids.map((id, i) => `<button class="qz-dot ${hasAns(d.answers[id], z.qs[id]) ? 'done' : ''} ${i === z.cur ? 'cur' : ''}" data-act="qz-go" data-v="${i}" aria-label="第 ${i + 1} 题">${i + 1}</button>`).join('');
  const n = d.qids.filter(id => hasAns(d.answers[id], z.qs[id])).length;
  $('#qz-count').textContent = `第 ${z.cur + 1} / ${d.qids.length} 题 · 已答 ${n}`;
}
function quizQ(i) { const z = S.quiz; return z.qs[z.d.qids[i]]; }
function quizAns(id) { const d = S.quiz.d; return d.answers[id] || (d.answers[id] = {}); }

function quizShow(i) {
  const z = S.quiz; if (!z) return;
  quizLeave();
  z.cur = Math.max(0, Math.min(z.d.qids.length - 1, i));
  z.shownAt = Date.now();
  const q = quizQ(z.cur), a = quizAns(q.id), ch = isChoice(q);
  const tab = a.ink || (a.strokes && (a.strokes.s || []).length) ? 'ink' : (a.images || []).length ? 'photo' : (a.text || '').trim() ? 'text' : (store.get('tiku-qz-tab', 'ink'));
  const opts = ch ? `<div class="qz-opts ${optCols(q.options)}">${Object.entries(q.options).map(([k, v]) => `<button class="qz-opt ${(a.choice || '').includes(k) ? 'on' : ''}" data-act="qz-opt" data-v="${esc(k)}"><b>${esc(k)}</b><span>${tex(v)}</span></button>`).join('')}</div>
    <div class="qz-hint hand">${q.type === '多选' ? '多选题：可以选多个，再点一次取消' : '单选题：点一个选项'}</div>` : '';
  $('#qz-stage').innerHTML = `<article class="card q sheet qz-q" data-q="${esc(q.id)}">
    <div class="q-head"><span class="no">${z.cur + 1}</span><span class="type">${esc(q.type)}</span><span class="sep"></span>${dots(q.difficulty)}<span class="sep"></span>${qMeta(q)}${q.points ? `<span class="tag">${q.points} 分</span>` : ''}</div>
    ${window.ctxHTML ? ctxHTML(q, true) : ''}<div class="q-stem">${tex(q.stem)}</div>
    ${q.figures.length ? `<div class="q-figs">${q.figures.map(f => `<img src="${esc(f)}" alt="题图" data-zoom>`).join('')}</div>` : ''}
    ${opts}
    <div class="qz-ans ${ch ? 'draft' : ''}">
      <div class="qz-tabs" role="tablist">
        <span class="qz-tabs-l">${ch ? '草稿纸（不批改）' : '作答'}</span>
        <button class="qz-tab ${tab === 'ink' ? 'on' : ''}" data-act="qz-tab" data-v="ink">${qic('pen')}手写</button>
        ${ch ? '' : `<button class="qz-tab ${tab === 'photo' ? 'on' : ''}" data-act="qz-tab" data-v="photo">${ic('camera')}拍照</button>
        <button class="qz-tab ${tab === 'text' ? 'on' : ''}" data-act="qz-tab" data-v="text">${qic('kbd')}打字</button>`}
      </div>
      <div class="qz-pane" data-pane="ink" ${tab === 'ink' ? '' : 'hidden'}>
        <div class="qz-tools">
          <button class="qz-tool on" data-act="qz-pen" data-v="k" title="黑笔"><i style="background:#1F1E1D"></i></button>
          <button class="qz-tool" data-act="qz-pen" data-v="b" title="蓝笔"><i style="background:#2F6DB5"></i></button>
          <button class="qz-tool" data-act="qz-pen" data-v="r" title="红笔"><i style="background:#C4472B"></i></button>
          <button class="qz-tool" data-act="qz-pen" data-v="e" title="橡皮">${qic('eraser')}</button>
          <span class="sep"></span>
          <button class="qz-tool" data-act="qz-undo" title="撤销">${qic('undo')}</button>
          <button class="qz-tool" data-act="qz-clear" title="清空">${ic('trash')}</button>
          <button class="qz-tool" data-act="qz-longer" title="纸加长">${qic('longer')}</button>
          <span class="spacer"></span><span class="tag" id="qz-ink-st"></span>
        </div>
        <div class="qz-paper"><canvas id="qz-canvas"></canvas></div>
        <div class="tag qz-pen-tip">${matchMedia('(pointer: coarse)').matches ? '用 Apple Pencil 写，手指可以上下滑动；没有笔也可以直接用手指写' : '按住鼠标写字；在 iPad 上可以用 Apple Pencil'}</div>
      </div>
      ${ch ? '' : `<div class="qz-pane" data-pane="photo" ${tab === 'photo' ? '' : 'hidden'}>
        <div class="qz-photos" id="qz-photos"></div>
        <label class="btn"><input type="file" accept="image/*" multiple hidden id="qz-file">${ic('camera')}拍照或选图片</label>
        <span class="tag">在纸上写好，拍清楚整道题的过程，可以传多张</span>
      </div>
      <div class="qz-pane" data-pane="text" ${tab === 'text' ? '' : 'hidden'}>
        <textarea class="textarea ruled qz-text" id="qz-text" placeholder="写出过程和结果，公式可以用 $...$，例如 $E=U+Ir$">${esc(a.text || '')}</textarea>
      </div>`}
    </div>
  </article>`;
  quizDots();
  typeset($('#qz-stage'));
  if (!ch) quizPhotos();
  quizInkInit(a);
  const ta = $('#qz-text');
  if (ta) ta.addEventListener('input', () => { a.text = ta.value; quizSaveSoon(q.id); quizDots(); });
  const fi = $('#qz-file');
  if (fi) fi.addEventListener('change', () => quizAddPhotos(q.id, [...fi.files]).finally(() => { fi.value = ''; }));
  $('[data-act=qz-prev]').disabled = z.cur === 0;
  const last = z.cur === z.d.qids.length - 1, nx = $('[data-act=qz-next]');
  nx.textContent = last ? '检查一遍，交卷' : '下一题 →';
  nx.dataset.act = last ? 'qz-submit' : 'qz-next';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
// 离开一题：记下用时、马上保存
function quizLeave() {
  const z = S.quiz; if (!z || z.shownAt == null || z.d.status === 'done') return;
  const q = quizQ(z.cur); if (!q) return;
  const a = quizAns(q.id);
  a.sec = (a.sec || 0) + (Date.now() - z.shownAt) / 1000;
  z.shownAt = Date.now();
  if (z.ink && z.ink.dirty) quizInkFlush();
  quizSave(q.id);
}
function quizSaveSoon(id, ms = 700) {
  const z = S.quiz; clearTimeout(z.saveT[id]);
  z.saveT[id] = setTimeout(() => quizSave(id), ms);
}
async function quizSave(id) {
  const z = S.quiz; if (!z || z.d.status === 'done') return;
  clearTimeout(z.saveT[id]);
  const a = quizAns(id);
  const body = { choice: a.choice || '', text: a.text || '', images: a.images || [], ink: a.ink || '', strokes: a.strokes || null, sec: Math.round(a.sec || 0) };
  try { await api(`/api/quiz/${z.id}/answer`, { method: 'POST', body: { qid: id, answer: body } }); z.saved = Date.now(); }
  catch (e) { toast('⚠︎ 没保存上：' + esc(e.message), 3000); }
}

// ---------- 拍照 ----------
function quizPhotos() {
  const box = $('#qz-photos'); if (!box) return;
  const a = quizAns(quizQ(S.quiz.cur).id);
  box.innerHTML = (a.images || []).map((n, i) => `<div class="qz-ph"><img src="${esc(__up(n))}" data-zoom alt="作答照片"><button class="icon-btn" data-act="qz-img-rm" data-v="${i}" aria-label="删掉">${ic('x')}</button></div>`).join('');
}
async function quizAddPhotos(id, files) {
  const a = quizAns(id);
  for (const f of files.slice(0, 6)) {
    if ((a.images || []).length >= 6) { toast('一道题最多 6 张照片'); break; }
    try {
      toast('正在上传照片…', 1200);
      const r = await api('/api/upload', { method: 'POST', body: { data: await downscale(f, 2000) } });
      (a.images = a.images || []).push(r.name);
      quizPhotos(); quizDots();
    } catch (e) { fail(e); }
  }
  quizSave(id);
}

// ---------- 手写板 ----------
// 笔画用相对宽度的坐标（0–1000）存，转屏、换设备都能还原；导出白底图片给豆包看
function quizInkInit(a) {
  const cv = $('#qz-canvas'); if (!cv) { S.quiz.ink = null; return; }
  const st = a.strokes && Array.isArray(a.strokes.s) ? a.strokes : { h: 700, s: [] };
  a.strokes = st;
  const ink = S.quiz.ink = { cv, a, st, color: 'k', erase: false, cur: null, dirty: false, penSeen: S.quiz.penSeen || false };
  const paper = cv.parentNode;
  const fit = () => {
    const w = paper.clientWidth; if (!w) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1), h = Math.round(st.h / 1000 * w);
    cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ink.k = w / 1000; ink.dpr = dpr;
    quizInkDraw();
  };
  ink.fit = fit; fit();
  if (S.quiz.ro) S.quiz.ro.disconnect();
  S.quiz.ro = new ResizeObserver(() => { if (Math.abs(cv.width / ink.dpr - paper.clientWidth) > 1) fit(); });
  S.quiz.ro.observe(paper);
  cv.style.touchAction = ink.penSeen ? 'pan-y' : 'none';
  const pt = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / ink.k), Math.round((e.clientY - r.top) / ink.k), Math.round((e.pointerType === 'pen' ? (e.pressure || .5) : .5) * 100)]; };
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen' && !ink.penSeen) { ink.penSeen = S.quiz.penSeen = true; cv.style.touchAction = 'pan-y'; }
    if (e.pointerType === 'touch' && ink.penSeen) return;  // 有笔时手指只用来滑动，防止手掌误触
    if (e.button > 0) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (_) { /* */ }
    ink.cur = { c: ink.erase ? 'e' : ink.color, p: pt(e) };
    ink.pid = e.pointerId;
    quizInkSeg(ink.cur, 0);
  });
  cv.addEventListener('pointermove', e => {
    if (!ink.cur || e.pointerId !== ink.pid) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs) { const p = pt(ev), P = ink.cur.p, n = P.length; if (Math.abs(p[0] - P[n - 3]) + Math.abs(p[1] - P[n - 2]) < 1) continue; P.push(...p); quizInkSeg(ink.cur, P.length / 3 - 2); }
  });
  const end = e => {
    if (!ink.cur || e.pointerId !== ink.pid) return;
    if (ink.cur.p.length === 3) ink.cur.p.push(ink.cur.p[0] + 1, ink.cur.p[1], ink.cur.p[2]);  // 点一下也留个点
    st.s.push(ink.cur); ink.cur = null;
    quizInkDraw();
    ink.dirty = true; $('#qz-ink-st').textContent = '…';
    clearTimeout(ink.t); ink.t = setTimeout(quizInkFlush, 1400);
    quizDots();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  // iPad Safari：pointer 事件的 preventDefault 拦不住滚动，pan-y 下笔竖着写会被当成滑动（页面跳、笔画断）。
  // 在 touch 层拦：笔（stylus）一律不滚；正在写字时手掌碰到哪里都不滚；还没用过笔时手指也是写字。
  const isPen = e => [...e.changedTouches, ...e.touches].some(t => t.touchType === 'stylus');
  const block = e => { if (e.cancelable && (isPen(e) || ink.cur || !ink.penSeen)) e.preventDefault(); };
  cv.addEventListener('touchstart', block, { passive: false });
  cv.addEventListener('touchmove', block, { passive: false });
  if (!S.quizPalm) {  // 手掌落在画板外也不能把页面带走
    S.quizPalm = true;
    document.addEventListener('touchmove', e => { const k = S.quiz && S.quiz.ink; if (k && k.cur && e.cancelable) e.preventDefault(); }, { passive: false });
  }
}
function quizInkWidth(c, pr) { return c === 'e' ? 28 : 2.3 * (0.45 + pr / 100 * 1.1); }
function quizInkSeg(s, i) {
  const ink = S.quiz.ink, g = ink.cv.getContext('2d'), P = s.p, f = ink.k * ink.dpr;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.globalCompositeOperation = s.c === 'e' ? 'destination-out' : 'source-over';
  g.strokeStyle = s.c === 'e' ? '#000' : s.c === 'k' ? (getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#1F1E1D') : (INK_COLORS[s.c] || INK_COLORS.k)[1];
  const j = Math.max(0, i), k = Math.min(P.length / 3 - 1, j + 1);
  g.lineWidth = quizInkWidth(s.c, P[k * 3 + 2]) * f;
  g.beginPath(); g.moveTo(P[j * 3] * f, P[j * 3 + 1] * f); g.lineTo(P[k * 3] * f, P[k * 3 + 1] * f); g.stroke();
  g.restore();
}
function quizInkPaint(g, st, f, forExport) {
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#1F1E1D';
  for (const s of st.s) {
    const P = s.p, n = P.length / 3;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalCompositeOperation = s.c === 'e' ? 'destination-out' : 'source-over';
    g.strokeStyle = s.c === 'e' ? '#000' : s.c === 'k' && !forExport ? ink : (INK_COLORS[s.c] || INK_COLORS.k)[1];
    for (let i = 1; i < n; i++) {
      g.lineWidth = quizInkWidth(s.c, P[i * 3 + 2]) * f;
      g.beginPath();
      // 用相邻点的中点做二次曲线，线条更顺
      const x0 = i > 1 ? (P[(i - 2) * 3] + P[(i - 1) * 3]) / 2 : P[0], y0 = i > 1 ? (P[(i - 2) * 3 + 1] + P[(i - 1) * 3 + 1]) / 2 : P[1];
      const x1 = (P[(i - 1) * 3] + P[i * 3]) / 2, y1 = (P[(i - 1) * 3 + 1] + P[i * 3 + 1]) / 2;
      g.moveTo(x0 * f, y0 * f); g.quadraticCurveTo(P[(i - 1) * 3] * f, P[(i - 1) * 3 + 1] * f, (i === n - 1 ? P[i * 3] : x1) * f, (i === n - 1 ? P[i * 3 + 1] : y1) * f);
      g.stroke();
    }
    g.restore();
  }
}
function quizInkDraw() {
  const ink = S.quiz.ink; if (!ink) return;
  const g = ink.cv.getContext('2d');
  g.clearRect(0, 0, ink.cv.width, ink.cv.height);
  quizInkPaint(g, ink.st, ink.k * ink.dpr, false);
}
// 把手写导出成白底图片上传，存成这道题的答案
async function quizInkFlush() {
  const z = S.quiz, ink = z && z.ink; if (!ink || !ink.dirty) return;
  ink.dirty = false; clearTimeout(ink.t);
  const a = ink.a, q = quizQ(z.cur), st = ink.st;
  const drawn = st.s.some(s => s.c !== 'e');
  if (isChoice(q)) { a.ink = ''; quizSave(q.id); const el = $('#qz-ink-st'); if (el) el.textContent = '草稿已保存'; return; }
  if (!drawn) { a.ink = ''; quizSave(q.id); const el = $('#qz-ink-st'); if (el) el.textContent = ''; return; }
  // 裁到写过的范围（下边留一点），宽度固定 1400px
  let maxY = 0; for (const s of st.s) for (let i = 1; i < s.p.length; i += 3) maxY = Math.max(maxY, s.p[i]);
  const W = 1400, f = W / 1000, H = Math.round(Math.min(st.h, maxY + 60) * f);
  const c = document.createElement('canvas'); c.width = W; c.height = Math.max(200, H);
  const lay = document.createElement('canvas'); lay.width = c.width; lay.height = c.height;
  quizInkPaint(lay.getContext('2d'), st, f, true);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(lay, 0, 0);
  try {
    const r = await api('/api/upload', { method: 'POST', body: { data: c.toDataURL('image/png') } });
    a.ink = r.name;
    await quizSave(q.id);
    const el = $('#qz-ink-st'); if (el && S.quiz && quizQ(S.quiz.cur) === q) el.textContent = '已保存';
  } catch (e) { ink.dirty = true; const el = $('#qz-ink-st'); if (el) el.textContent = '没保存上'; }
}

// ---------- 交卷 ----------
async function quizSubmit() {
  const z = S.quiz; if (!z) return;
  quizLeave();
  if (z.ink && z.ink.dirty) await quizInkFlush();
  const miss = z.d.qids.map((id, i) => hasAns(z.d.answers[id], z.qs[id]) ? 0 : i + 1).filter(Boolean);
  if (!await window.__henjiConfirm(miss.length ? `还有第 ${miss.join('、')} 题没作答，确定交卷？\n没作答的题不会记进学习记录。` : '确定交卷？交卷后不能再改答案。')) return;
  await Promise.all(z.d.qids.map(id => quizSave(id)));
  const r = await api(`/api/quiz/${z.id}/submit`, { method: 'POST', body: {} });
  quizStop();
  S.quiz = null; S.quizPending = { id: z.id, ids: r.pending, ai: r.ai };
  route();
}
function quizStop() {
  const z = S.quiz; if (!z) return;
  clearInterval(z.timer);
  if (z.ro) z.ro.disconnect();
}

// ---------- 结果页 ----------
function quizResultHTML(d) {
  const qs = Object.fromEntries(d.questions.map(q => [q.id, q]));
  const n = d.qids.length, rs = d.results;
  const score = Object.values(rs).reduce((s, r) => s + ({ 对: 1, 半对: .5 }[r.result] || 0), 0);
  const cnt = k => Object.values(rs).filter(r => r.result === k).length;
  const wrong = d.qids.filter(id => rs[id] && rs[id].result !== '对');
  const unans = d.qids.filter(id => !hasAns(d.answers[id], qs[id])).length;
  const secs = d.qids.reduce((s, id) => s + ((d.answers[id] || {}).sec || 0), 0);
  return `<div class="wrap narrow qz-res" id="qz-res" data-qz="${d.id}">
    <div class="row" style="margin-bottom:14px"><a class="btn sm ghost" href="#/quiz">← 全部答卷</a><span class="spacer"></span><button class="btn sm ghost" data-act="qz-del" data-v="${d.id}">${ic('trash')}删除这套</button></div>
    <div class="card pad qz-sum">
      <div><div class="eyebrow">${esc((d.finished || '').slice(0, 16).replace('T', ' '))} 交卷 · 用时 ${fmtSec(secs)}</div><h1 class="title" style="margin:2px 0 6px">${esc(d.title)}</h1>
        <div class="row small" id="qz-sum-row"><span>${mark('对')} ${cnt('对')}</span><span>${mark('半对')} ${cnt('半对')}</span><span>${mark('错')} ${cnt('错')}</span><span class="muted">未作答 ${unans}</span></div></div>
      <div class="qz-big"><b id="qz-score">${+score.toFixed(1)}</b><span>/ ${n}</span><div class="hand">${score >= n * .85 ? '漂亮！' : score >= n * .6 ? '不错，把错题弄懂' : '别灰心，错题就是提分点'}</div></div>
      <div class="qz-sum-acts">${wrong.length ? `<button class="btn sm primary" data-act="qz-redo" data-v="${esc(wrong.join(','))}">错题再做一遍（${wrong.length}）</button><button class="btn sm" data-act="qz-wrong-bk" data-v="${esc(wrong.join(','))}">错题放进练习篮</button>` : ''}
        <button class="btn sm" data-act="ask" data-v="${esc(`我刚做完在线答题「${d.title}」，帮我分析一下这次的错题和该补的知识点。`)}"><span class="spark sm"></span>让豆包总结</button></div>
    </div>
    ${d.qids.map((id, i) => qs[id] ? quizResCard(d, qs[id], i) : '').join('')}
  </div>`;
}
function quizResCard(d, q, i) {
  const a = d.answers[q.id] || {}, r = d.results[q.id], ch = isChoice(q), key = (q.answer || '').replace(/[^A-H]/g, '');
  const opts = ch ? `<div class="qz-opts ro ${optCols(q.options)}">${Object.entries(q.options).map(([k, v]) => {
    const mine = (a.choice || '').includes(k), right = key.includes(k);
    return `<div class="qz-opt ${mine ? 'on' : ''} ${right ? 'right' : mine ? 'wrong' : ''}"><b>${esc(k)}</b><span>${tex(v)}</span>${right ? '<em>答案</em>' : mine ? '<em>你选的</em>' : ''}</div>`;
  }).join('')}</div>` : '';
  const mine = ch ? '' : `<div class="qz-mine">${a.ink ? `<img src="${esc(__up(a.ink))}" data-zoom alt="手写作答">` : ''}${(a.images || []).map(n => `<img src="${esc(__up(n))}" data-zoom alt="作答照片">`).join('')}${(a.text || '').trim() ? `<div class="qz-mine-t md">${md(a.text)}</div>` : ''}${hasAns(a) ? '' : '<div class="muted small">没有作答</div>'}</div>`;
  return `<article class="card q sheet qz-r ${r ? 'r-' + resKind(r.result) : ''}" data-q="${esc(q.id)}" id="qzr-${i}">
    <div class="q-head"><span class="no">${i + 1}</span><span class="type">${esc(q.type)}</span><span class="sep"></span>${dots(q.difficulty)}<span class="sep"></span>${qMeta(q)}
      <span class="right qz-verdict">${quizVerdict(d, q)}</span></div>
    ${window.ctxHTML ? ctxHTML(q, true) : ''}<div class="q-stem">${tex(q.stem)}</div>
    ${q.figures.length ? `<div class="q-figs">${q.figures.map(f => `<img loading="lazy" src="${esc(f)}" alt="题图" data-zoom>`).join('')}</div>` : ''}
    ${opts}
    ${ch ? (a.choice ? '' : '<div class="muted small" style="margin-top:8px">没有选</div>') : `<div class="qz-lab">我的作答</div>${mine}`}
    <div class="qz-comment">${r && r.comment ? `<div class="qz-lab"><span class="spark sm"></span>豆包批注</div><div class="md">${md(r.comment)}</div>` : ''}</div>
    <details class="qz-key" ${r && r.result !== '对' ? 'open' : ''}><summary>${ic('eye')}答案与解析</summary>${ansHTML(q)}</details>
    <div class="qz-judge">${quizJudge(q, r, a)}</div>
    <div class="q-foot"><div class="kps">${q.kp.map(k => `<a class="chip" href="#/bank?kp=${encodeURIComponent(k.id)}">${esc(k.id)} ${esc(k.name)}</a>`).join('')}</div><div class="acts">
      <button class="icon-btn" data-act="q-ai" title="问豆包"><span class="spark sm"></span></button>
      <a class="icon-btn" href="#/q/${encodeURIComponent(q.id)}" title="详情">${ic('arrow')}</a></div></div>
  </article>`;
}
function quizVerdict(d, q) {
  const r = d.results[q.id], a = d.answers[q.id] || {};
  if (r) return `${mark(r.result, true)}<span class="tag">${{ auto: '自动判', ai: '豆包批', self: '自己判' }[r.by] || ''}${r.error_type ? ' · ' + esc(r.error_type) : ''}</span>`;
  if (!hasAns(a, q)) return '<span class="tag">未作答</span>';
  if (S.quizGrading && S.quizGrading.has(q.id)) return '<span class="tag qz-busy"><span class="spark sm spin"></span>豆包批改中…</span>';
  return '<span class="tag warn">待批改</span>';
}
function quizJudge(q, r, a) {
  const cur = r ? r.result : '';
  return `<span class="small muted">${r ? '判得不对？改一下：' : hasAns(a, q) ? '自己判：' : '没作答，也可以记一下：'}</span>
    ${['对', '半对', '错'].map(k => `<button class="chip ${cur === k ? 'on' : ''}" data-act="qz-res" data-v="${k}">${k}</button>`).join('')}
    ${r && r.result !== '对' ? `<select class="qz-err" data-act="qz-err" aria-label="错因">${S.meta.errors.map(e => `<option ${r.error_type === e ? 'selected' : ''}>${esc(e)}</option>`).join('')}</select>` : ''}
    ${!isChoice(q) && hasAns(a) ? `<button class="btn sm ghost" data-act="qz-regrade">${r && r.by === 'ai' ? '让豆包重批' : '让豆包批改'}</button>` : ''}`;
}
function quizRefreshCard(d, qid) {
  const q = (S.quizRes.qs || {})[qid], el = $(`.qz-r[data-q="${CSS.escape(qid)}"]`); if (!q || !el) return;
  const i = d.qids.indexOf(qid);
  const tmp = document.createElement('div'); tmp.innerHTML = quizResCard(d, q, i);
  const nu = tmp.firstElementChild, keyOpen = $('details.qz-key', el).open;
  el.replaceWith(nu);
  if (keyOpen) $('details.qz-key', nu).open = true;
  typeset(nu);
  const n = d.qids.length, score = Object.values(d.results).reduce((s, r) => s + ({ 对: 1, 半对: .5 }[r.result] || 0), 0);
  const sc = $('#qz-score'); if (sc) sc.textContent = +score.toFixed(1);
  const cnt = k => Object.values(d.results).filter(r => r.result === k).length;
  const row = $('#qz-sum-row'); if (row) row.innerHTML = `<span>${mark('对')} ${cnt('对')}</span><span>${mark('半对')} ${cnt('半对')}</span><span>${mark('错')} ${cnt('错')}</span><span class="muted">未作答 ${d.qids.filter(id => !hasAns(d.answers[id], S.quizRes.qs[id])).length}</span>`;
  void n;
}
// 并行批改（最多同时 3 题），每批完一题就更新那张卡片
async function quizGradeAll(d, ids) {
  S.quizGrading = S.quizGrading || new Set();
  const todo = ids.filter(id => !S.quizGrading.has(id));
  todo.forEach(id => S.quizGrading.add(id));
  todo.forEach(id => quizRefreshCard(d, id));
  let k = 0;
  const worker = async () => {
    while (k < todo.length) {
      const id = todo[k++];
      try {
        const r = await api(`/api/quiz/${d.id}/grade`, { method: 'POST', body: { qid: id, again: !!(d.results[id]) } });
        d.results[id] = r.result;
      } catch (e) {
        S.quizGrading.delete(id); quizRefreshCard(d, id);
        const el = $(`.qz-r[data-q="${CSS.escape(id)}"] .qz-comment`);
        if (el) el.innerHTML = `<div class="qz-fail">豆包没批出来（${esc(e.message)}）。可以点「让豆包批改」再试，或者对照答案自己判。</div>`;
        continue;
      }
      S.quizGrading.delete(id);
      if (S.quizRes && S.quizRes.d === d) quizRefreshCard(d, id);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

VIEWS.quiz = {
  async render(arg, params, soft) {
    if (!S.meta) await loadMeta();
    if (!arg) { quizStop(); S.quiz = null; return quizListHTML(); }
    const id = +arg;
    if (soft && ((S.quiz && S.quiz.id === id) || (S.quizRes && S.quizRes.d.id === id))) return null;  // 不打断正在写的字
    quizStop();
    const d = await api('/api/quiz/' + id);
    if (d.status === 'done') { S.quiz = null; S.quizRes = { d, qs: Object.fromEntries(d.questions.map(q => [q.id, q])) }; return quizResultHTML(d); }
    S.quizRes = null;
    const qmap = Object.fromEntries(d.questions.map(q => [q.id, q]));
    const first = d.qids.findIndex(x => !hasAns(d.answers[x], qmap[x]));
    S.quiz = { id, d, qs: qmap, cur: first < 0 ? 0 : first, saveT: {}, shownAt: null, penSeen: false };
    return quizShellHTML(d);
  },
  after(arg, params, soft) {
    if (!arg || soft) return;
    if (S.quiz && S.quiz.id === +arg) {
      const z = S.quiz;
      quizShow(z.cur);
      const total = () => z.d.qids.reduce((s, id) => s + ((z.d.answers[id] || {}).sec || 0), 0) + (z.shownAt ? (Date.now() - z.shownAt) / 1000 : 0);
      z.timer = setInterval(() => { if (S.quiz !== z || S.route !== 'quiz') { clearInterval(z.timer); return; } const el = $('#qz-time'); if (el) el.textContent = fmtSec(total()); }, 1000);
      return;
    }
    if (S.quizRes && S.quizRes.d.id === +arg) {
      const d = S.quizRes.d, p = S.quizPending && S.quizPending.id === d.id ? S.quizPending : null;
      S.quizPending = null;
      // 交卷后自动请豆包批改；以后再打开时，已经作答但还没结果的也补上
      const ids = d.qids.filter(id => !d.results[id] && hasAns(d.answers[id], S.quizRes.qs[id]) && !isChoice(S.quizRes.qs[id] || {}));
      if (ids.length && (p ? p.ai : S.meta.ai.enabled)) quizGradeAll(d, ids);
    }
  },
};

// 离开答题页、切到后台时把当前这题存好
window.__quizRouteCheck = () => { if (S.quiz && !curHash().startsWith('#/quiz/' + S.quiz.id)) { quizLeave(); quizStop(); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S.quiz) quizLeave(); });
document.addEventListener('keydown', e => {
  if (!S.quiz || S.route !== 'quiz' || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); quizShow(S.quiz.cur + 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); quizShow(S.quiz.cur - 1); }
  else if (/^[a-hA-H]$/.test(e.key)) { const b = $(`.qz-opt[data-v="${e.key.toUpperCase()}"]`); if (b) b.click(); }
});

async function quizFromIds(ids, title) {
  if (!ids.length) { toast('没有题'); return; }
  const r = await api('/api/quiz', { method: 'POST', body: { ids, title } });
  if (S.ai && S.ai.open && getComputedStyle($('#ai')).position === 'fixed') aiClose();  // 面板盖在页面上时先收起
  go('#/quiz/' + r.id);
}

// 统一处理 qz- 开头的按钮
async function quizAct(act, v, a) {
  const z = S.quiz;
  switch (act) {
    case 'qz-go': return quizShow(+v);
    case 'qz-prev': return quizShow(z.cur - 1);
    case 'qz-next': return quizShow(z.cur + 1);
    case 'qz-submit': return quizSubmit();
    case 'qz-opt': {
      const q = quizQ(z.cur), ans = quizAns(q.id);
      let c = ans.choice || '';
      if (q.type === '多选') c = c.includes(v) ? c.replace(v, '') : c + v; else c = c === v ? '' : v;
      ans.choice = [...c].sort().join('');
      $$('.qz-opt', $('#qz-stage')).forEach(b => b.classList.toggle('on', ans.choice.includes(b.dataset.v)));
      quizDots(); quizSave(q.id);
      return;
    }
    case 'qz-tab': {
      store.set('tiku-qz-tab', v);
      $$('.qz-tab', $('#qz-stage')).forEach(b => b.classList.toggle('on', b.dataset.v === v));
      $$('.qz-pane', $('#qz-stage')).forEach(p => { p.hidden = p.dataset.pane !== v; });
      if (v === 'ink' && z.ink) z.ink.fit();
      if (v === 'text') { const t = $('#qz-text'); if (t) t.focus(); }
      return;
    }
    case 'qz-pen': {
      if (!z.ink) return;
      z.ink.erase = v === 'e'; if (v !== 'e') z.ink.color = v;
      $$('[data-act=qz-pen]', $('#qz-stage')).forEach(b => b.classList.toggle('on', b === a));
      return;
    }
    case 'qz-undo': if (z.ink && z.ink.st.s.length) { z.ink.st.s.pop(); quizInkDraw(); z.ink.dirty = true; clearTimeout(z.ink.t); z.ink.t = setTimeout(quizInkFlush, 1000); quizDots(); } return;
    case 'qz-clear': if (z.ink && z.ink.st.s.length && await window.__henjiConfirm('清空这页手写？')) { z.ink.st.s = []; quizInkDraw(); z.ink.dirty = true; quizInkFlush(); quizDots(); } return;
    case 'qz-longer': if (z.ink) { z.ink.st.h = Math.min(4000, z.ink.st.h + 500); z.ink.fit(); quizSaveSoon(quizQ(z.cur).id); } return;
    case 'qz-img-rm': { const q = quizQ(z.cur), ans = quizAns(q.id); ans.images.splice(+v, 1); quizPhotos(); quizDots(); return quizSave(q.id); }
    case 'qz-del': {
      if (!await window.__henjiConfirm('删除这套答卷？已经记进学习记录的对错不会删除。')) return;
      await api('/api/quiz/' + v, { method: 'DELETE' });
      quizStop(); S.quiz = null; S.quizRes = null;
      return go('#/quiz');
    }
    case 'qz-res': {
      const d = S.quizRes.d, qid = a.closest('[data-q]').dataset.q, old = d.results[qid];
      const err = v === '对' ? '' : (old && old.error_type) || '其他';
      const r = await api(`/api/quiz/${d.id}/result`, { method: 'POST', body: { qid, result: v, error_type: err } });
      d.results[qid] = r.result; quizRefreshCard(d, qid);
      return toast(`已改成「${v}」，学习记录也同步了`);
    }
    case 'qz-regrade': {
      const d = S.quizRes.d, qid = a.closest('[data-q]').dataset.q;
      return quizGradeAll(d, [qid]);
    }
    case 'qz-redo': return quizFromIds(v.split(','), `错题重做 · ${S.quizRes ? S.quizRes.d.title : ''}`.slice(0, 40));
    case 'qz-wrong-bk': await api('/api/basket', { method: 'POST', body: { op: 'add', ids: v.split(',') } }); await softMeta(); renderNav(); return toast('错题已放进练习篮');
    case 'qz-basket': {
      const ids = $$('#bk-list .bk-item').map(x => x.dataset.q), ti = $('#pp-title');
      return quizFromIds(ids, ti ? ti.value : '');
    }
    case 'qz-from-chat': return quizFromIds(v.split(','), '');
  }
}
// 选错因（select 用 change，不走点击）
document.addEventListener('change', async e => {
  const s = e.target.closest('.qz-err'); if (!s || !S.quizRes) return;
  const d = S.quizRes.d, qid = s.closest('[data-q]').dataset.q, r0 = d.results[qid]; if (!r0) return;
  try { const r = await api(`/api/quiz/${d.id}/result`, { method: 'POST', body: { qid, result: r0.result, error_type: s.value } }); d.results[qid] = r.result; quizRefreshCard(d, qid); toast('错因已更新'); } catch (err) { fail(err); }
});

// 豆包回复里推荐了 ≥2 道题：在下面加“在线做这几题”
function quizChatButtons(root) {
  $$('.msg.bot .md', root || document).forEach(m => {
    if ($('.qz-mk', m)) return;
    const ids = [...new Set($$('.qref', m).map(x => x.dataset.q))];
    if (ids.length < 2) return;
    m.insertAdjacentHTML('beforeend', `<div class="qz-mk"><button class="btn sm primary" data-act="qz-from-chat" data-v="${esc(ids.join(','))}">${qic('pen')}在线做这 ${ids.length} 题</button><span class="tag">点选项、手写或拍照作答，交卷自动批改</span></div>`);
  });
}

// 豆包面板盖在页面上时（iPad 竖屏、手机），点题卡或“开始答题”要先把面板收起来，不然看不到跳过去的页面
document.addEventListener('click', e => {
  const l = e.target.closest('#ai a[href^="#/"]');
  if (l && S.ai && S.ai.open && getComputedStyle($('#ai')).position === 'fixed') aiClose();
});
