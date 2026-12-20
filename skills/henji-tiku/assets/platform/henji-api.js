/* 痕迹重构平台 · 豆包版：在浏览器里模拟痕迹重构网站的接口，数据来自 tiku.py platform 打包进来的题库。
   规则和 tiku.py 一致（最近 5 次、错后连对 3 次、第 1/3/7 天复习）。新作答先存在这台设备的浏览器里，
   点“交给豆包”导出成文字，豆包用 tiku.py import-log 记进题库。 */
(function () {
  'use strict';
  const D = window.HENJI;
  const KEY = 'henji-platform:' + D.key;
  const SUBS = D.subjects.map(x => x.id);
  const SUBJ = {}; D.subjects.forEach(x => { SUBJ[x.id] = x; });
  const SOF = {}; D.subjects.forEach(x => x.tree.forEach(c => { SOF[c.id] = x.id; c.kps.forEach(k => { SOF[k.id] = x.id; }); }));
  let CUR = SUBS[0] || '物理';
  const sub = () => SUBJ[CUR] || { id: CUR, tree: [], books: [], errors: D.errors };
  const RESULTS = { '对': 1, '半对': 0.5, '错': 0 };
  const REVIEW_GAPS = [1, 3, 7];
  const QI = {}, BY = {};
  D.questions.forEach(q => {
    QI[q.id] = q;
    q.kpids = q.kp.map(k => k.id);
    q.kp.forEach(k => (BY[k.id] = BY[k.id] || []).push(q));
  });
  const KPORDER = {};
  Object.keys(D.kpname).forEach((k, i) => { KPORDER[k] = i; });
  const byOrder = (a, b) => (KPORDER[a] ?? 1e9) - (KPORDER[b] ?? 1e9);

  // ---------- 存储 ----------
  const fresh = () => ({ attempts: [], marks: {}, basket: [], learned: D.learned.slice(), learnedFrom: D.sig.learned, quizzes: [], site: {}, siteFrom: D.sig.site, rev: 1, siteRev: 1, aid: 100000, qz: 1 });
  let S;
  try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { S = fresh(); }
  // 豆包改过题库里的已学范围或外观（重新生成了平台），以题库为准
  if (S.learnedFrom !== D.sig.learned) { S.learned = D.learned.slice(); S.learnedFrom = D.sig.learned; }
  if (S.siteFrom !== D.sig.site) { S.site = {}; S.siteFrom = D.sig.site; }
  // 已经记进题库的作答（时间到分钟 + 题号相同）从本机待交列表里去掉
  const akey = a => String(a.time).replace('T', ' ').slice(0, 16) + '|' + (a.qid || '');
  const BASE = (D.attempts || []).map((a, i) => Object.assign({ id: i + 1, base: true }, a));
  const BASEKEY = new Set(BASE.map(akey));
  S.attempts = S.attempts.filter(a => !BASEKEY.has(akey(a)));
  S.basket = S.basket.filter(i => D.questions.some(q => q.id === i));
  const STROKES = {}; // 手写笔迹很大，只留在内存里
  const UP = {}; // 上传的图片（data URL），只留在内存里
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 隐私模式或存满 */ } };
  const bump = site => { S.rev++; if (site) S.siteRev++; save(); };
  window.__up = n => UP[n] || '';
  window.__demoReset = () => { try { localStorage.removeItem(KEY); } catch (e) { /* 忽略 */ } };

  // ---------- 小工具 ----------
  const pad = n => String(n).padStart(2, '0');
  const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoDay(new Date());
  const now = () => { const d = new Date(); return `${isoDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
  const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDay(d); };
  const site = () => Object.assign({}, D.site, S.site);
  const inSub = k => SOF[k] === CUR;
  function rngFrom(seed) {
    let h = 1779033703 ^ String(seed).length;
    for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; }
    return function () { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  }
  const norm = s => String(s || '').replace(/\\[a-zA-Z]+|[\s$\\{}^_（）()，。、：；,.:;！？!?“”"'　]/g, '');
  const grams = s => { s = norm(s); const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
  const GR = {};
  const qgrams = q => GR[q.id] || (GR[q.id] = grams(q.stem + Object.values(q.options || {}).join('')));

  class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
  const bad = msg => { throw new HttpError(400, msg); };

  // ---------- 作答和掌握度（照搬 core.py） ----------
  const allAttempts = () => BASE.concat(S.attempts).sort((a, b) => a.time < b.time ? -1 : a.time > b.time ? 1 : a.id - b.id);
  const attempts = () => allAttempts().filter(a => (a.subject || SOF[a.kp[0]]) === CUR);
  function kpState(ats) {
    ats = ats || attempts();
    const per = {};
    ats.forEach(a => a.kp.forEach(k => (per[k] = per[k] || []).push(a)));
    const st = {};
    for (const [k, lst] of Object.entries(per)) {
      const recent = lst.slice(-5);
      const rate = recent.reduce((s, a) => s + RESULTS[a.result], 0) / recent.length;
      let streak = 0, lastWrong = null;
      for (let i = lst.length - 1; i >= 0; i--) { if (lst[i].result === '对') streak++; else { lastWrong = lst[i]; break; } }
      let due = null;
      if (lastWrong && streak < REVIEW_GAPS.length) due = addDays(lst[lst.length - 1].time.slice(0, 10), REVIEW_GAPS[streak]);
      let status;
      if (!lastWrong && rate >= 0.8) status = '会';
      else if (streak >= REVIEW_GAPS.length) status = '会';
      else if (rate < 0.5) status = '不会';
      else status = '不稳';
      st[k] = { n: lst.length, rate: Math.round(rate * 100) / 100, status, due, last: lst[lst.length - 1].time.slice(0, 10), streak };
    }
    return st;
  }
  function doneSets(ats) {
    const ids = new Set(ats.filter(a => a.qid).map(a => a.qid));
    const fps = new Set([...ids].filter(i => QI[i]).map(i => QI[i].fp));
    return [ids, fps];
  }
  function qStatus() {
    const out = {};
    attempts().forEach(a => { if (a.qid) out[a.qid] = { result: a.result, time: a.time }; });
    return out;
  }
  function streakDays() {
    const days = new Set(allAttempts().map(a => a.time.slice(0, 10)));
    let n = 0, d = today();
    if (!days.has(d)) d = addDays(d, -1);
    while (days.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function stats() {
    const st = kpState(), ats = attempts(), lr = S.learned.filter(inSub), t = today();
    return { subject: CUR, total: D.questions.filter(q => q.subject === CUR).length, custom: 0, attempts: ats.length, today: ats.filter(a => a.time.slice(0, 10) === t).length,
      done_q: new Set(ats.filter(a => a.qid).map(a => a.qid)).size, learned: lr.length,
      mastered: lr.filter(k => (st[k] || {}).status === '会').length,
      due: lr.filter(k => st[k] && st[k].due && st[k].due <= t).length, streak: streakDays(),
      rate: ats.length ? Math.round(ats.reduce((s, a) => s + RESULTS[a.result], 0) / ats.length * 100) / 100 : null };
  }
  function expand(ids) {
    const out = [], badIds = [];
    (ids || []).forEach(i => { i = String(i || '').trim(); if (D.chapters[i]) out.push(...D.chapters[i]); else if (D.kpname[i]) out.push(i); else if (i) badIds.push(i); });
    return [out, badIds];
  }
  function record(result, qid, errorType, note, opt = {}) {
    if (!(result in RESULTS)) bad('result 只能是 对、错、半对');
    if (result !== '对' && !D.errors.includes(errorType)) errorType = '其他';
    let kps;
    if (qid) {
      if (!QI[qid]) bad(`没有 ${qid} 这道题`);
      kps = QI[qid].kpids.slice();
    } else {
      const [k, b] = expand(opt.kp);
      if (b.length || !k.length) bad('不在库里的题要给正确的小知识点编号');
      if (!note) bad('不在库里的题要写题目大意');
      kps = k;
    }
    let t = now();
    if (opt.day) t = opt.day + t.slice(10);
    if (opt.ext_key && S.attempts.some(a => a.ext_key === opt.ext_key)) return null;
    const a = { id: S.aid++, time: t, qid: qid || null, subject: qid ? QI[qid].subject : (SOF[kps[0]] || CUR), kp: kps, result, error_type: errorType || null, note: note || null,
      source: opt.source || null, minutes: opt.minutes ?? null, via: opt.via || '网站', ext_key: opt.ext_key || null };
    S.attempts.push(a);
    bump();
    return { id: a.id, time: a.time, kp: kps, result };
  }
  const delAttempt = aid => {
    if (BASE.some(a => a.id === aid)) bad('这条已经记进题库了，要删就跟豆包说“删掉 XX 题那条记录”');
    S.attempts = S.attempts.filter(a => a.id !== aid); bump();
  };

  // ---------- 题目 ----------
  const ANSWER_KEYS = ['answer', 'explanation', 'explanation_figures', 'traps', 'methods', 'value_note', 'source_book'];
  function decorate(qs, answer) {
    const st = qStatus(), bk = new Set(S.basket);
    return qs.map(q => {
      const d = Object.assign({}, q);
      delete d.fp; delete d.sim; delete d.dup; delete d.kpids;
      if (!answer) ANSWER_KEYS.forEach(k => delete d[k]);
      d.last = st[q.id] || null;
      d.star = (S.marks[q.id] || {}).star || 0;
      d.in_basket = bk.has(q.id);
      return d;
    });
  }
  function search(p) {
    const ats = attempts();
    const exclude = p.get('hide_done') === '1';
    const [doneIds, fps] = exclude ? doneSets(ats) : [new Set(), new Set()];
    const status = p.get('status') || '';
    const last = qStatus();
    const kp = p.get('kp') || '', want = kp ? new Set(expand([kp])[0]) : null;
    const kw = norm(p.get('q') || ''), longKw = kw.length >= 12, g = longKw ? grams(p.get('q')) : null;
    const type = p.get('type') || '', origin = p.get('origin') || '', book = p.get('book') || '', material = p.get('material') || '';
    const gd = p.get('gd') === '1', unc = p.get('unc') === '1';
    const dmin = parseFloat(p.get('dmin') || 0) || 0, dmax = parseFloat(p.get('dmax') || 5) || 5;
    const ids = (p.get('ids') || '').split(',').filter(Boolean);
    const subject = ids.length ? '' : (p.get('subject') || CUR);
    if (p.get('custom') === '1') return [];
    let res = [];
    for (const q of (ids.length ? ids.map(i => QI[i]).filter(Boolean) : D.questions)) {
      if (subject && q.subject !== subject) continue;
      if (want && !q.kpids.some(k => want.has(k))) continue;
      if (type && q.type !== type) continue;
      if (origin && !(q.origin_kind || '').includes(origin)) continue;
      if (book && q.book !== book) continue;
      if (material && q.material !== material) continue;
      if (gd && !q.guangdong) continue;
      if (!(dmin <= q.difficulty && q.difficulty <= dmax)) continue;
      if (unc && !q.uncertain) continue;
      if (exclude && (doneIds.has(q.id) || fps.has(q.fp))) continue;
      if (status === 'done' && !last[q.id]) continue;
      if (status === 'undone' && last[q.id]) continue;
      if (status === 'wrong' && !['错', '半对'].includes((last[q.id] || {}).result)) continue;
      if (status === 'right' && (last[q.id] || {}).result !== '对') continue;
      if (status === 'star' && !(S.marks[q.id] || {}).star) continue;
      if (status === 'basket' && !S.basket.includes(q.id)) continue;
      let score = 0;
      if (kw) {
        if (longKw) {
          const gq = qgrams(q); let inter = 0; g.forEach(x => { if (gq.has(x)) inter++; });
          if (!norm(q.stem).includes(kw) && inter / Math.max(1, g.size) < 0.5) continue;
          score = inter / Math.max(1, g.size);
        } else if (!norm(q.stem + Object.values(q.options || {}).join('') + q.id).includes(kw)) continue;
      }
      res.push([score, q]);
    }
    const sort = p.get('sort') || '';
    if (kw && longKw) res.sort((a, b) => b[0] - a[0]);
    else if (sort === 'difficulty') res.sort((a, b) => a[1].difficulty - b[1].difficulty);
    else if (sort === '-difficulty') res.sort((a, b) => b[1].difficulty - a[1].difficulty);
    else if (sort === 'gk') res.sort((a, b) => ((a[1].origin_kind !== '高考真题') - (b[1].origin_kind !== '高考真题')) || ((!a[1].guangdong) - (!b[1].guangdong)));
    res = res.map(x => x[1]);
    if (sort === 'random') { const r = rngFrom(p.get('seed') || 'x'); for (let i = res.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [res[i], res[j]] = [res[j], res[i]]; } }
    return res;
  }
  function list(p) {
    const res = search(p);
    const page = Math.max(0, parseInt(p.get('page') || 0) || 0);
    const size = Math.min(50, Math.max(5, parseInt(p.get('size') || 20) || 20));
    return { total: res.length, page, size, items: decorate(res.slice(page * size, (page + 1) * size)) };
  }
  function one(qid) {
    const q = QI[qid];
    if (!q) throw new HttpError(404, '没有这道题');
    const d = decorate([q], true)[0];
    d.history = attempts().filter(a => a.qid === qid);
    d.mark = S.marks[qid] || { star: 0, note: null };
    d.similar = decorate(q.sim.map(i => QI[i]).filter(Boolean));
    d.dups = q.dup.map(i => QI[i]).filter(Boolean).map(x => ({ id: x.id, book_name: x.book_name, material: x.material }));
    d.cards = q.kpids.filter(k => D.cards[k]).map(k => D.cards[k]);
    return d;
  }

  // ---------- 推题（照搬 core.recommend） ----------
  function pick(kp, scope, ids, fps, lo, hi, used, rnd, preferSingle = true) {
    const cand = (BY[kp] || []).filter(q => !ids.has(q.id) && !fps.has(q.fp) && !used.has(q.id) && q.kpids.every(k => scope.has(k)) && lo <= q.difficulty && q.difficulty <= hi);
    if (!cand.length) return null;
    const score = q => rnd() + (q.origin_kind === '高考真题' ? 1 : 0) + (q.guangdong ? 0.5 : 0) + (q.material === '测评卷' ? 0.5 : 0)
      - (q.uncertain ? 1.5 : 0) + (preferSingle && q.kp.length === 1 ? 0.8 : 0) + (q.kpids[0] === kp ? 0.6 : 0);
    let best = null, bs = -Infinity;
    cand.forEach(q => { const s = score(q); if (s > bs) { bs = s; best = q; } });
    return best;
  }
  function recommend(n, mode, chapter, seed) {
    const rnd = rngFrom(seed || today());
    const ats = attempts(), lr = new Set(S.learned);
    const focus = S.learned.filter(k => D.kpch[k] && inSub(k) && (!chapter || D.kpch[k] === chapter)).sort(byOrder);
    if (!focus.length) bad(`还没设置${CUR}的已学范围：去「知识图谱」点「设置已学范围」，或者跟豆包说“${CUR}学到第几章了”`);
    const st = kpState(ats), [ids, fps] = doneSets(ats), t = today();
    let plan = [];
    if (mode === '诊断') plan = focus.filter(k => !st[k]).map(k => [k, '摸底', 2.5, 3.5]);
    else if (mode === '日常') {
      const due = focus.filter(k => st[k] && st[k].due && st[k].due <= t).sort((a, b) => st[a].due < st[b].due ? -1 : 1);
      plan.push(...due.map(k => [k, `复习（第 ${st[k].streak + 1} 次）`, 2, 3.5]));
      const busy = new Set([...due, ...focus.filter(k => (st[k] || {}).last === t)]);
      plan.push(...focus.filter(k => (st[k] || {}).status === '不会' && !busy.has(k)).map(k => [k, '不会', 2, 3]));
      plan.push(...focus.filter(k => (st[k] || {}).status === '不稳' && !busy.has(k)).map(k => [k, '不稳', 3, 4]));
      plan.push(...focus.filter(k => !st[k]).map(k => [k, '未测', 2.5, 3.5]));
    } else if (mode === '提高') plan = focus.filter(k => (st[k] || {}).status === '会').map(k => [k, '拔高', 3.5, 5]);
    else bad('mode 只能是 诊断、日常、提高');
    const used = new Set(), out = [];
    for (const [k, why, lo, hi] of plan) {
      if (out.length >= n) break;
      const q = pick(k, lr, ids, fps, lo, hi, used, rnd) || pick(k, lr, ids, fps, 1, 5, used, rnd, false);
      if (q) { used.add(q.id); out.push([q, k, why]); }
    }
    const items = decorate(out.map(x => x[0]));
    items.forEach((it, i) => { it.reason = `${D.kpname[out[i][1]]} · ${out[i][2]}`; it.reason_kp = out[i][1]; });
    return { items, rest: Math.max(0, plan.length - out.length) };
  }
  function mastery(chapter) {
    const st = kpState(), t = today();
    const scope = S.learned.filter(k => D.kpch[k] && inSub(k) && (!chapter || D.kpch[k] === chapter));
    const groups = { '不会': [], '不稳': [], '未测': [], '会': [] };
    scope.forEach(k => groups[st[k] ? st[k].status : '未测'].push(k));
    return { groups, due: scope.filter(k => st[k] && st[k].due && st[k].due <= t), state: st };
  }
  function report(days) {
    const since = addDays(today(), -(days - 1));
    const rec = attempts().filter(a => a.time >= since);
    const res = {}, errs = {}, wrong = {}, byDay = {};
    rec.forEach(a => {
      res[a.result] = (res[a.result] || 0) + 1;
      const d = a.time.slice(0, 10); byDay[d] = byDay[d] || [0, 0]; byDay[d][0]++; byDay[d][1] += RESULTS[a.result];
      if (a.result !== '对') { const e = a.error_type || '其他'; errs[e] = (errs[e] || 0) + 1; a.kp.forEach(k => { wrong[k] = (wrong[k] || 0) + 1; }); }
    });
    const daylist = [];
    for (let i = 0; i < days; i++) { const d = addDays(today(), -(days - 1 - i)); daylist.push({ day: d, n: (byDay[d] || [0])[0], score: (byDay[d] || [0, 0])[1] }); }
    return { since, total: rec.length, result: res, errors: Object.fromEntries(Object.entries(errs).sort((a, b) => b[1] - a[1])),
      wrong_kp: Object.entries(wrong).sort((a, b) => b[1] - a[1]).slice(0, 10), days: daylist };
  }
  function meta() {
    const st = kpState(), lr = new Set(S.learned);
    const tree = sub().tree.map(c => ({ id: c.id, name: c.name, book: c.book,
      kps: c.kps.map(k => Object.assign({ id: k.id, name: k.name, gk: k.gk, count: k.count, learned: lr.has(k.id), card: k.card }, st[k.id] || { status: '未测' })) }));
    return { site: site(), tree, subject: CUR, subjects: D.subjects.map(x => ({ id: x.id, count: x.count })), books: sub().books, types: D.types,
      origins: sub().origins, materials: sub().materials, errors: D.errors, stats: stats(), basket: S.basket.slice(), rev: S.rev,
      ai: { enabled: false, model: '' }, local: false, lan: [], pin: null, sync_file: '', study_dir: '' };
  }

  // ---------- 出卷：生成一页可打印的网页 ----------
  const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const texH = s => escH(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  const abs = u => new URL(u, location.href).href;
  function paperHTML(ids, title, withAns) {
    const qs = ids.map(i => QI[i]).filter(Boolean);
    if (!qs.length) bad('练习篮是空的');
    title = title || `${CUR}练习（${qs.length} 题）`;
    const body = qs.map((q, i) => `<div class="q"><div class="stem"><b>${i + 1}.</b> ${texH(q.stem)}</div>
      ${Object.keys(q.options || {}).length ? `<div class="opts">${Object.entries(q.options).map(([k, v]) => `<span>${k}. ${texH(v)}</span>`).join('')}</div>` : ''}
      ${q.figures.map(f => `<img src="${escH(abs(f))}">`).join('')}</div>`).join('');
    const ans = withAns ? `<h2>答案与解析</h2>${qs.map((q, i) => `<div class="a"><b>${i + 1}.</b> ${texH(q.answer)}<div class="ex">${texH(q.explanation)}</div>${(q.explanation_figures || []).map(f => `<img src="${escH(abs(f))}">`).join('')}</div>`).join('')}` : '';
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escH(title)}</title>
<style>body{font:15px/1.8 "Songti SC","STSong",serif;max-width:760px;margin:32px auto;padding:0 24px;color:#1F1E1D}
h1{text-align:center;font-size:22px;margin:0 0 4px}.sub{text-align:center;color:#777;font-size:13px;margin-bottom:24px}
.q{margin:0 0 20px;break-inside:avoid}.opts{display:flex;flex-wrap:wrap;gap:4px 28px;margin:4px 0 0 1.4em}
img{max-width:60%;max-height:260px;display:block;margin:8px 0 0 1.4em}h2{font-size:18px;margin-top:36px;break-before:page}
.a{margin:0 0 14px}.ex{color:#444;margin-left:1.4em}.bar{position:fixed;right:16px;top:16px}
.bar button{font:14px sans-serif;padding:6px 14px;border-radius:8px;border:1px solid #ccc;background:#fff;cursor:pointer}
@media print{.bar{display:none}body{margin:0 auto}}</style>
<script>window.MathJax={tex:{inlineMath:[['$','$'],['\\\\(','\\\\)']]},svg:{fontCache:'global'}};</script>
<script src="https://cdn.bootcdn.net/ajax/libs/mathjax/3.2.2/es5/tex-svg.js" async onerror="var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js';document.head.appendChild(s)"></script></head><body>
<div class="bar"><button onclick="print()">打印 / 存成 PDF</button></div>
<h1>${escH(title)}</h1><div class="sub">痕迹重构 · ${today()} · 共 ${qs.length} 题</div>${body}${ans}</body></html>`;
  }

  // ---------- 在线答题（照搬 core.quiz_*） ----------
  const quizGet = id => S.quizzes.find(z => z.id === id) || null;
  const isChoice = q => ['单选', '多选'].includes(q.type) && Object.keys(q.options || {}).length > 0;
  const hasAnswer = (a, q) => !!a && (q && isChoice(q) ? !!a.choice : !!(a.choice || (a.text || '').trim() || (a.images || []).length || a.ink));
  function gradeChoice(q, choice) {
    const ans = String(q.answer || '').replace(/[（(][^）)]*[）)]/g, '').toUpperCase();
    const key = [...new Set(ans.replace(/[^A-H]/g, ''))].sort().join('');
    const got = [...new Set(choice || '')].sort().join('');
    if (!key) return null;
    if (got === key) return '对';
    if (q.type === '多选' && got && [...got].every(c => key.includes(c))) return '半对';
    return '错';
  }
  function quizView(z) {
    if (!z) throw new HttpError(404, '没有这套题');
    const d = JSON.parse(JSON.stringify(z));
    Object.entries(d.answers).forEach(([qid, a]) => { if (STROKES[z.id + ':' + qid]) a.strokes = STROKES[z.id + ':' + qid]; });
    d.questions = decorate(z.qids.map(i => QI[i]).filter(Boolean), z.status === 'done');
    return d;
  }
  function quizBrief(z) {
    return { id: z.id, title: z.title, status: z.status, n: z.qids.length, answered: z.qids.filter(i => hasAnswer(z.answers[i], QI[i])).length,
      graded: Object.keys(z.results).length, score: Object.values(z.results).reduce((s, r) => s + RESULTS[r.result], 0),
      created: z.created, finished: z.finished, types: [...new Set(z.qids.filter(i => QI[i]).map(i => QI[i].type))].sort() };
  }
  function quizSetResult(z, qid, result, errorType, comment, by) {
    if (!(result in RESULTS)) bad('result 只能是 对、错、半对');
    if (result !== '对' && !D.errors.includes(errorType)) errorType = '其他';
    if (result === '对') errorType = '';
    if (!QI[qid] || !z.qids.includes(qid)) bad('这道题不在这套里');
    const old = z.results[qid] || {};
    S.attempts = S.attempts.filter(a => a.ext_key !== `quiz${z.id}:${qid}` && a.id !== old.aid);
    const sec = (z.answers[qid] || {}).sec;
    const rec = record(result, qid, errorType, (comment || '').slice(0, 300), { source: `在线答题 #${z.id}`, minutes: sec ? Math.round(sec / 6) / 10 : null, via: '在线答题', ext_key: `quiz${z.id}:${qid}` });
    const res = { result, error_type: errorType, comment: comment || old.comment || '', by, aid: rec.id, ai: old.ai || null };
    z.results[qid] = res; z.updated = now(); bump();
    return res;
  }

  // ---------- 路由 ----------
  async function handle(method, url, body) {
    const p = url.searchParams, path = url.pathname;
    let m;
    if (p.get('subj') && SUBJ[p.get('subj')]) CUR = p.get('subj');
    if (path === '/api/health') return { ok: true };
    if (path === '/api/rev') return { rev: S.rev, site: S.siteRev };
    if (path === '/api/meta') return meta();
    if (path === '/api/questions') return list(p);
    if (path === '/api/questions/new') bad('加题请跟豆包说：拍照发给它“整理进题库”，或者直接把题目发给它');
    if ((m = path.match(/^\/api\/q\/(.+)\/edit$/))) bad('改题请跟豆包说，比如“' + decodeURIComponent(m[1]) + ' 的答案应该是 B”');
    if ((m = path.match(/^\/api\/q\/(.+)$/))) return one(decodeURIComponent(m[1]));
    if (path === '/api/attempt') {
      const r = record(body.result || '', body.qid || '', body.error_type || '', body.note || '', { kp: body.kp, source: body.source, minutes: body.minutes, day: body.day });
      const st = kpState();
      return { ok: true, attempt: r, state: Object.fromEntries(r.kp.map(k => [k, st[k] || null])) };
    }
    if ((m = path.match(/^\/api\/attempt\/(\d+)$/))) { delAttempt(+m[1]); return { ok: true }; }
    if (path === '/api/mark') {
      const cur = S.marks[body.qid] || { star: 0, note: null };
      if (body.star != null) cur.star = +body.star;
      if (body.note != null) cur.note = String(body.note).slice(0, 20000);
      S.marks[body.qid] = cur; bump();
      return cur;
    }
    if (path === '/api/basket') {
      if (method === 'GET') return { ids: S.basket.slice(), items: decorate(S.basket.map(i => QI[i]).filter(Boolean)) };
      const ids = body.ids || [];
      if (body.op === 'add') ids.forEach(i => { if (QI[i] && !S.basket.includes(i)) S.basket.push(i); });
      else if (body.op === 'remove') S.basket = S.basket.filter(i => !ids.includes(i));
      else if (body.op === 'order') S.basket = [...ids.filter(i => S.basket.includes(i)), ...S.basket.filter(i => !ids.includes(i))];
      else if (body.op === 'clear') S.basket = [];
      else bad('op 不对');
      bump();
      return { ids: S.basket.slice() };
    }
    if (path === '/api/paper') {
      if (method === 'GET') return { papers: [] };
      return { html: paperHTML(body.ids || S.basket, body.title || '', !!body.with_answers), url: '' };
    }
    if (path === '/api/mastery') return mastery(p.get('chapter') || '');
    if (path === '/api/progress') {
      const [ks, b] = expand(body.ids || []);
      if (b.length) bad('不认识这些编号：' + b.join('、'));
      const mode = body.mode || 'add';
      let cur = new Set(S.learned);
      if (mode === 'set') cur = new Set(ks); else if (mode === 'add') ks.forEach(k => cur.add(k)); else if (mode === 'remove') ks.forEach(k => cur.delete(k)); else bad('mode 只能是 set、add、remove');
      S.learned = [...cur].sort(byOrder); bump();
      return { learned: S.learned };
    }
    if (path === '/api/recommend') {
      try { return recommend(parseInt(p.get('n') || 10), p.get('mode') || '日常', p.get('chapter') || '', p.get('seed') || today()); }
      catch (e) { if (e instanceof HttpError) return { error: e.message, items: [] }; throw e; }
    }
    if (path === '/api/report') return report(parseInt(p.get('days') || 7));
    if (path === '/api/log') {
      const lim = Math.min(200, parseInt(p.get('limit') || 60));
      return { items: attempts().reverse().slice(0, lim).map(a => Object.assign({}, a, { via: a.base ? (a.via || '题库') : '本机·待交给豆包', stem: QI[a.qid] ? QI[a.qid].stem.slice(0, 80) : (a.note || ''), kp_names: a.kp.map(k => D.kpname[k] || k) })) };
    }
    if (path === '/api/site') {
      if (method === 'GET') return site();
      for (const [k, v] of Object.entries(body)) {
        if (!(k in D.site) || v == null) continue;
        if (k === 'accent' && !/^#[0-9a-fA-F]{6}$/.test(v)) bad('accent 要写成 #D97757 这样的颜色');
        S.site[k] = String(v);
      }
      bump(true);
      return site();
    }
    if (path === '/api/config') bad('这一项跟豆包说就行');
    if (path === '/api/mine') return { subjects: {}, docs: [], packs: [] };
    if (path === '/api/guide') return { title: '', md: '' };
    if (path === '/api/upload') {
      const data = String(body.data || '');
      if (!data.startsWith('data:image/')) bad('只能上传图片');
      const name = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      UP[name] = data;
      return { name, url: data };
    }
    if (path === '/api/chats') return method === 'GET' ? { chats: [] } : bad('请把问题复制给豆包');
    if ((m = path.match(/^\/api\/chats\/\d+$/))) return method === 'GET' ? { messages: [] } : { ok: true };
    if ((m = path.match(/^\/api\/kpcard\/(.+)$/))) { const c = D.cards[decodeURIComponent(m[1])]; if (!c) throw new HttpError(404, '这个知识点还没有讲解卡片'); return c; }
    if (path === '/api/quiz') {
      if (method === 'GET') return { quizzes: S.quizzes.slice().reverse().slice(0, 40).map(quizBrief) };
      const ids = [...new Set((body.ids || []).filter(i => QI[i]))].slice(0, 40);
      if (!ids.length) bad('没有可用的题号');
      const d = new Date(), t = now();
      const z = { id: S.qz++, title: String(body.title || '').slice(0, 60) || `${pad(d.getMonth() + 1)}-${pad(d.getDate())} 在线练习（${ids.length} 题）`,
        qids: ids, source: '网站', status: 'doing', answers: {}, results: {}, created: t, updated: t, finished: null };
      S.quizzes.push(z); bump();
      return { id: z.id };
    }
    if ((m = path.match(/^\/api\/quiz\/(\d+)(?:\/(answer|submit|grade|result))?$/))) {
      const z = quizGet(+m[1]);
      if (!m[2]) {
        if (method === 'DELETE') { S.quizzes = S.quizzes.filter(x => x.id !== +m[1]); bump(); return { ok: true }; }
        return quizView(z);
      }
      if (!z) bad('没有这套题');
      if (m[2] === 'answer') {
        if (z.status === 'done') bad('已经交卷了');
        const qid = String(body.qid || '');
        if (!z.qids.includes(qid)) bad('这道题不在这套里');
        const a = Object.assign({}, body.answer || {});
        if (a.strokes) { STROKES[z.id + ':' + qid] = a.strokes; delete a.strokes; }
        if ('choice' in a) a.choice = [...new Set(String(a.choice || '').toUpperCase().replace(/[^A-H]/g, ''))].sort().join('');
        a.images = (a.images || []).slice(0, 6); a.text = String(a.text || '').slice(0, 5000);
        a.sec = Math.max(0, Math.min(36000, parseInt(a.sec) || 0));
        z.answers[qid] = a; z.updated = now(); save();
        return { ok: true, answer: a };
      }
      if (m[2] === 'submit') {
        if (z.status !== 'done') { z.status = 'done'; z.finished = now(); }
        const pending = [];
        for (const qid of z.qids) {
          const q = QI[qid], a = z.answers[qid];
          if (!q || z.results[qid] || !hasAnswer(a, q)) continue;
          if (isChoice(q)) { const r = gradeChoice(q, a.choice); if (r) { quizSetResult(z, qid, r, r === '对' ? '' : '其他', '', 'auto'); continue; } }
          pending.push(qid);
        }
        bump();
        return { pending, ai: false, quiz: quizView(z) };
      }
      if (m[2] === 'grade') throw new HttpError(502, '大题请自己判对错；拿不准就点「问问豆包」，把题号和你的答案复制给豆包批改');
      if (m[2] === 'result') return { result: quizSetResult(z, String(body.qid || ''), body.result || '', body.error_type || '', null, 'self') };
    }
    throw new HttpError(404, '这个功能在豆包版里不可用，可以直接跟豆包说');
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const u = typeof input === 'string' ? input : input.url;
    if (!u.startsWith('/api/')) return realFetch(input, init);
    const o = init || {};
    const method = (o.method || 'GET').toUpperCase();
    let body = {};
    if (o.body) { try { body = JSON.parse(o.body) || {}; } catch (e) { body = {}; } }
    const json = (data, status) => new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
    try {
      return json(await handle(method, new URL(u, 'http://demo.local'), body));
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: '平台出错了：' + e.message }, 500);
    }
  };

  // ---------- 交给豆包：把本机的新作答、改过的已学范围和外观导出成文字 ----------
  function exportText() {
    const lines = [];
    S.attempts.slice().sort((a, b) => a.time < b.time ? -1 : 1).forEach(a => {
      if (!a.qid) return;
      const clean = x => String(x || '').replace(/[|\n\r]+/g, ' ').trim();
      lines.push(['作答', a.time.replace('T', ' '), a.qid, a.result, a.result === '对' ? '' : clean(a.error_type), clean(a.note)].join('|'));
    });
    const n = lines.length;
    const lr = S.learned.slice().sort().join(','), base = D.learned.slice().sort().join(',');
    if (lr !== base) SUBS.forEach(sj => lines.push(['进度', sj, S.learned.filter(k => SOF[k] === sj && k.includes('.')).join(',')].join('|')));
    if (Object.keys(S.site).length) lines.push('外观|' + JSON.stringify(S.site));
    return { text: lines.join('\n'), n, extra: lines.length - n };
  }
  window.__henjiPending = () => { const e = exportText(); return e.n + e.extra; };
  window.__henjiClear = () => { S.attempts = []; S.learned = D.learned.slice(); S.site = {}; bump(true); };
  function copyText(t) {
    const fallback = () => { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* 忽略 */ } ta.remove(); };
    try { if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).catch(fallback); } catch (e) { /* 忽略 */ }
    fallback(); return Promise.resolve();
  }
  window.__henjiCopy = copyText;
  window.__henjiAsk = (text, ctx) => copyText(`（来自痕迹重构平台${ctx ? '，' + ctx : ''}）\n${text}`);
  // 豆包预览窗口会静默拦掉 confirm()（马上当“取消”返回）。先试原生的；瞬间返回 false 说明被拦了，就在页面里弹确认框
  const nativeConfirm = window.confirm.bind(window);
  window.__henjiConfirm = function (msg) {
    const t0 = Date.now();
    let ok = false;
    try { ok = nativeConfirm(msg); } catch (e) { ok = false; }
    if (ok || Date.now() - t0 > 60) return Promise.resolve(ok);
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.className = 'henji-ex';
      box.innerHTML = `<div class="henji-ex-card" style="width:min(420px,100%)"><p style="white-space:pre-line;font-size:15px;color:var(--ink)"></p>
        <div class="henji-ex-row"><span style="flex:1"></span><button class="btn ghost" data-x="no">取消</button><button class="btn primary" data-x="yes">确定</button></div></div>`;
      box.querySelector('p').textContent = msg;
      box.addEventListener('click', ev => {
        const x = ev.target.dataset.x;
        if (ev.target === box || x === 'no') { box.remove(); resolve(false); }
        if (x === 'yes') { box.remove(); resolve(true); }
      });
      document.body.appendChild(box);
      box.querySelector('[data-x=yes]').focus();
    });
  };

  // 新窗口被拦（豆包预览里常见）时，卷子直接在页面里打开
  window.__henjiShowPaper = function (html) {
    const box = document.createElement('div');
    box.className = 'henji-paper';
    box.innerHTML = `<div class="henji-paper-bar"><b>练习卷</b><span style="flex:1"></span>
<button class="btn sm" data-x="close">关闭</button></div>
      <iframe title="练习卷"></iframe>
      <div class="henji-paper-tip">点卷子右上角「打印 / 存成 PDF」。没反应的话，跟豆包说「把这几道题做成练习卷」，豆包会生成卷子文件给你下载。</div>`;
    const fr = box.querySelector('iframe');
    fr.srcdoc = html;
    box.addEventListener('click', ev => {
      const x = ev.target.dataset.x;
      if (x === 'close') box.remove();
    });
    document.body.appendChild(box);
  };

  window.__henjiOpenExport = function () {
    const e = exportText();
    const box = document.createElement('div');
    box.className = 'henji-ex';
    box.innerHTML = `<div class="henji-ex-card"><h3>交给豆包</h3>
      <p>${e.n ? `这台设备上有 <b>${e.n}</b> 条新作答` : '没有新作答'}${e.extra ? '，还有改过的已学范围 / 外观' : ''}。复制下面的文字，回到豆包（题库所在的项目）粘贴发送，说“记录这些作答”。豆包记好、重新生成平台以后，这里会自动清掉。</p>
      <textarea readonly></textarea>
      <div class="henji-ex-row"><button class="btn primary" data-x="copy">复制</button><button class="btn ghost" data-x="clear">已经交过了，清空</button><span style="flex:1"></span><button class="btn ghost" data-x="close">关闭</button></div></div>`;
    box.querySelector('textarea').value = e.text || '（没有要交的内容）';
    box.addEventListener('click', ev => {
      const x = ev.target.dataset.x;
      if (ev.target === box || x === 'close') box.remove();
      if (x === 'copy') copyText(e.text).then(() => { ev.target.textContent = '已复制'; });
      if (x === 'clear') window.__henjiConfirm('确认豆包已经记好了？清空后这台设备上没交的作答就没了。').then(ok => { if (ok) { window.__henjiClear(); box.remove(); location.reload(); } });
    });
    document.body.appendChild(box);
  };

  // 自定义 CSS 一打开就生效（真实网站是单独的 /custom.css）
  document.addEventListener('DOMContentLoaded', () => { const el = document.getElementById('custom-css'); if (el) el.textContent = site().custom_css || ''; });
})();
