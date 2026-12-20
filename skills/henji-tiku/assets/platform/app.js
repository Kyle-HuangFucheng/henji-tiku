/* 痕迹重构平台 · 前端（豆包版：接口在 henji-api.js 里模拟，数据来自 tiku.py platform） */
'use strict';

// ---------- 基础工具 ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 隐私模式 */ } } };

async function api(path, opt = {}) {
  const o = { headers: {}, ...opt };
  // 读数据的接口都带上当前学科，后端没用到的会忽略
  if ((!o.method || o.method === 'GET') && path.startsWith('/api/') && !/[?&]subj=/.test(path)) path += (path.includes('?') ? '&' : '?') + 'subj=' + encodeURIComponent(S.subject);
  if (o.body && typeof o.body !== 'string') { o.body = JSON.stringify(o.body); o.headers['Content-Type'] = 'application/json'; }
  let r;
  try { r = await fetch(path, o); } catch (e) { throw new Error('连不上服务器，检查电脑是否开着、是否在同一个网络'); }
  
  let j = null;
  try { j = await r.json(); } catch (e) { /* 非 JSON */ }
  if (!r.ok) throw new Error((j && j.error) || `请求失败（${r.status}）`);
  return j;
}

// 公式和文字：转义 HTML，保留 $…$ 给 MathJax
const tex = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
let mjReady = null;
function typeset(el) {
  if (!el || !window.MathJax) return;
  if (!mjReady) mjReady = (MathJax.startup && MathJax.startup.promise) ? MathJax.startup.promise : Promise.resolve();
  mjReady = mjReady.then(() => MathJax.typesetPromise ? MathJax.typesetPromise([el]) : null).catch(() => null);
}
function retypesetWhenLoaded() {
  if (window.MathJax && MathJax.typesetPromise) return typeset($('#main'));
  setTimeout(retypesetWhenLoaded, 300);
}

// ---------- 图标和手写元素 ----------
const I = {
  today: '<path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
  bank: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M9 8h7M9 11.5h5"/>',
  map: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="17" r="2.5"/><path d="M8.3 7 15.6 6.8M7.2 8.2l3.6 6.6M16.8 9.2l-3.5 5.8"/>',
  basket: '<path d="M5 9h14l-1.4 10.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5 9Z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/>',
  log: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  mine: '<path d="M6 3h11a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2-3-2V5a2 2 0 0 1 2-2Z" transform="translate(-.5 0)"/><path d="M8.5 8h7M8.5 12h5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  check: '<path d="M4 12.5 9.5 18 20 6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  send: '<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.5" r="3.5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  newchat: '<path d="M12 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6"/><path d="M18 15v6M15 18h6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  print: '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 3v5h5M4 13a8 8 0 0 0 14.3 4.9L20 16M20 21v-5h-5"/>',
  brain: '<path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h1V3H9ZM15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h-1V3h1Z"/>',
  grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
};
const ic = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;
const MARK = {
  ok: '<path style="--len:40" d="M3 13.5c2.5 2.2 4.6 4.8 6.3 7.6C13 13 18.5 6.5 27 2.5"/>',
  bad: '<path style="--len:30" d="M5 4c6 5.5 12 11.5 19 18"/><path style="--len:30" d="M23.5 4.5C16 9 10 15 4.5 21.5"/>',
  half: '<path style="--len:40" d="M3 13.5c2.5 2.2 4.6 4.8 6.3 7.6C13 13 18.5 6.5 27 2.5"/><path style="--len:14" d="M13 23.5 21 15"/>',
};
const resKind = r => r === '对' ? 'ok' : r === '错' ? 'bad' : r === '半对' ? 'half' : '';
const mark = (r, draw = false) => { const k = resKind(r); return k ? `<svg class="mark ${k} ${draw ? 'draw' : ''}" viewBox="0 0 30 26" aria-label="${r}">${MARK[k]}</svg>` : ''; };
const scribble = () => '<svg class="scribble draw" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true"><path style="--len:230" d="M3 9 C 30 4, 62 12, 96 7 S 160 3, 197 8"/></svg>';
const circ = () => '<svg class="circ draw" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path style="--len:320" d="M58 6 C 20 2, 3 18, 6 34 C 9 52, 50 58, 78 50 C 98 43, 99 18, 80 9 C 66 3, 45 4, 34 8"/></svg>';
const arrowNote = (t) => `<span class="margin-note"><svg viewBox="0 0 26 16" aria-hidden="true"><path d="M2 12 C 8 4, 16 3, 23 6"/><path d="M18 2 L23 6 L18 10"/></svg>${esc(t)}</span>`;
const dots = d => { let s = ''; for (let i = 1; i <= 5; i++) s += `<i class="${d >= i ? 'f' : d >= i - .5 ? 'h' : ''}"></i>`; return `<span class="dots" title="难度 ${d}">${s}</span>`; };

function toast(html, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = html;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, ms);
}
const fail = e => toast('⚠︎ ' + esc(e.message || e), 4000);

// ---------- 全局状态 ----------
const SUBJ = {
  物理: { icon: '⚛', hint: '帮我挑 6 道受力分析的题，别太难', sugg: ['今天该复习什么？帮我出一组题', '我物理哪里最薄弱？', '把我最近的错题讲一遍', '把今天的推荐题做成卷子'] },
  数学: { icon: '∑', hint: '帮我挑 6 道函数单调性的题', sugg: ['我数学哪些知识点最薄弱？', '挑 5 道导数的题，做完帮我批改', '讲讲函数零点问题的思路', '今天该复习什么？帮我出一组数学题'] },
  化学: { icon: '⚗', hint: '帮我挑 6 道氧化还原的题', sugg: ['我化学哪些知识点最薄弱？', '挑 5 道离子方程式的题给我练', '讲讲物质的量怎么算', '今天该复习什么？帮我出一组化学题'] },
  生物: { icon: '❦', hint: '帮我挑 6 道减数分裂的题', sugg: ['我生物哪些知识点最薄弱？', '挑 5 道遗传题给我练', '讲讲光合作用和呼吸作用的区别', '今天该复习什么？帮我出一组生物题'] },
  语文: { icon: '文', hint: '帮我挑 6 道文言实词和断句题', sugg: ['我语文哪些知识点最薄弱？', '挑 5 道文言文翻译题，做完帮我批改', '讲讲小说环境描写作用的答题模板', '今天该复习什么？帮我出一组语文题'] },
  英语: { icon: 'En', hint: '帮我挑 6 道定语从句的题', sugg: ['我英语哪些知识点最薄弱？', '挑 5 道完形填空的题给我练', '讲讲非谓语动词怎么选', '今天该复习什么？帮我出一组英语题'] },
  地理: { icon: '地', hint: '帮我挑 6 道正午太阳高度的题', sugg: ['我地理哪些知识点最薄弱？', '挑 5 道锋面气旋的题给我练', '讲讲地方时和区时怎么算', '今天该复习什么？帮我出一组地理题'] },
  历史: { icon: '史', hint: '帮我挑 6 道辛亥革命的题', sugg: ['我历史哪些知识点最薄弱？', '挑 5 道材料题给我练', '讲讲历史材料题的答题套路', '今天该复习什么？帮我出一组历史题'] },
  政治: { icon: '政', hint: '帮我挑 6 道经济生活的题', sugg: ['我政治哪些知识点最薄弱？', '挑 5 道主观题给我练', '讲讲政治主观题怎么踩点', '今天该复习什么？帮我出一组政治题'] },
};
const S = {
  subject: store.get('tiku-subj', '物理'),
  meta: null, rev: 0, siteRev: 0, route: '', params: {}, busy: 0,
  bank: { items: [], total: 0, page: 0, loading: false, key: '' },
  qcache: new Map(),
  ai: { open: false, cid: store.get('tiku-ai-cid', null), streaming: false, images: [], thinking: store.get('tiku-think', false), hist: false },
};

async function loadMeta() {
  S.meta = await api('/api/meta');
  if (S.meta.subject !== S.subject) { S.subject = S.meta.subject; store.set('tiku-subj', S.subject); }
  document.documentElement.dataset.subj = S.subject;
  S.rev = S.meta.rev;
  applySite();
  renderNav();
  return S.meta;
}
function applySite() {
  const s = S.meta.site;
  document.documentElement.style.setProperty('--accent', s.accent || '#D97757');
  // 换了主题色：红笔批注（下划线、圈、手写字）跟着变；默认橙色保持原样（含深色模式）
  const rs = document.documentElement.style, custom = s.accent && s.accent.toUpperCase() !== '#D97757';
  if (custom) { rs.setProperty('--pen', s.accent); rs.setProperty('--accent-ink', `color-mix(in srgb, ${s.accent} 80%, #000)`); }
  else { rs.removeProperty('--pen'); rs.removeProperty('--accent-ink'); }
  $('#brand-name').textContent = s.title; $('#brand-name-m').textContent = s.title;
  document.title = s.title;
  const st = S.meta.stats;
  $('#side-meta').innerHTML = `${esc(S.subject)} · 已学 <b>${st.learned}</b> 个知识点 · 会 <b>${st.mastered}</b><br>累计作答 <b>${st.attempts}</b> 次 · 连续 <b>${st.streak}</b> 天`;
}
function reloadCustomCss() { $('#custom-css').textContent = (S.meta && S.meta.site.custom_css) || ''; }

const NAV = [
  ['today', '今日', 'today'], ['bank', '题库', 'bank'], ['map', '知识图谱', 'map'], ['basket', '练习篮', 'basket'],
  ['quiz', '在线答题', 'pen'], ['log', '学习记录', 'log'], ['settings', '设置', 'settings'],
];
function subjSwitchHTML() {
  const subs = S.meta ? S.meta.subjects : [{ id: S.subject, count: 0 }];
  return subs.map(x => `<button class="${x.id === S.subject ? 'on' : ''}" data-act="subj" data-v="${esc(x.id)}" title="${esc(x.id)} · ${x.count} 题"><i>${esc((SUBJ[x.id] || {}).icon || x.id[0])}</i><span>${esc(x.id)}</span></button>`).join('');
}
async function setSubject(sj) {
  if (sj === S.subject) return;
  S.subject = sj; store.set('tiku-subj', sj); S.qcache.clear(); closePop();
  // 题目详情、知识点筛选是按学科的，切换后回到同一类页面的首页
  const keep = ['today', 'map', 'log', 'basket', 'quiz', 'mine', 'settings'];
  try { await loadMeta(); } catch (e) { fail(e); return; }
  if (S.route === 'bank') { setHash('#/bank', true); route(); } else if (keep.includes(S.route)) route(); else go('#/today');
}
function henjiBadge() { const n = window.__henjiPending ? window.__henjiPending() : 0; $$('.henji-n').forEach(el => { el.hidden = !n; el.textContent = n; }); }
function renderNav() {
  henjiBadge();
  const cur = S.route, b = S.meta ? S.meta.basket.length : 0, due = S.meta ? S.meta.stats.due : 0;
  $$('.subj-sw').forEach(el => { el.innerHTML = subjSwitchHTML(); });
  $('#nav').innerHTML = NAV.map(([k, t, i]) => `<a href="#/${k}" class="${cur === k ? 'on' : ''}">${ic(i)}<span>${t}</span>${
    k === 'basket' && b ? `<span class="badge">${b}</span>` : k === 'today' && due ? `<span class="badge">${due}</span>` : ''}</a>`).join('');
  const tabs = [['today', '今日', 'today'], ['bank', '题库', 'bank'], ['map', '图谱', 'map'], ['basket', '练习篮', 'basket'], ['log', '记录', 'log']];
  $('#tabbar').innerHTML = tabs.map(([k, t, i]) => `<a href="#/${k}" class="${cur === k || (k === 'log' && cur === 'settings') || (k === 'basket' && cur === 'quiz') ? 'on' : ''}">${ic(i)}<span>${t}</span>${
    k === 'basket' && b ? `<span class="badge">${b}</span>` : ''}</a>`).join('');
}

// ---------- 路由 ----------
// 豆包等预览窗口会拦住页面里的链接跳转、改不了地址：当前页面记在内存里，能改地址栏时顺便同步（浏览器返回键照常用）
let VHASH = location.hash;
const VSTACK = [];
const curHash = () => VHASH;
function setHash(h, replace) {
  if (!replace && h !== VHASH) VSTACK.push(VHASH);
  VHASH = h;
  try { history[replace ? 'replaceState' : 'pushState'](null, '', h); } catch (e) { /* 预览里不让改地址 */ }
}
function goBack() { const p = VSTACK.pop(); if (p == null) return go('#/bank'); VHASH = p; try { history.replaceState(null, '', p || '#/today'); } catch (e) { /* 同上 */ } closePop(); route(); }
window.addEventListener('popstate', () => { if (location.hash !== VHASH) { VHASH = location.hash; closePop(); route(); } });
window.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); go(a.getAttribute('href'));
}, true);
function parseHash() {
  const h = curHash().replace(/^#\/?/, '') || 'today';
  const [path, qs] = h.split('?');
  const parts = path.split('/');
  let params = {}, arg = parts.slice(1).join('/');
  try { params = Object.fromEntries(new URLSearchParams(qs || '')); } catch (e) { params = {}; }
  try { arg = decodeURIComponent(arg); } catch (e) { /* 地址里有坏的 %，按原样用 */ }
  return { name: parts[0] || 'today', arg, params };
}
const VIEWS = {};
let renderSeq = 0;
async function route(soft = false) {
  if (window.__quizRouteCheck) window.__quizRouteCheck();
  const { name, arg, params } = parseHash();
  const view = VIEWS[name] || VIEWS.today;
  const changed = S.route !== name || S.arg !== arg;
  S.route = name; S.arg = arg; S.params = params;
  renderNav();
  const seq = ++renderSeq;
  const main = $('#main');
  const y = window.scrollY;
  if (!soft && changed) { main.innerHTML = '<div class="wrap"><div class="skel" style="height:44px;width:40%;margin:10px 0 24px"></div><div class="skel" style="height:140px;margin-bottom:14px"></div><div class="skel" style="height:140px"></div></div>'; }
  try {
    const html = await view.render(arg, params, soft);
    if (seq !== renderSeq) return;
    if (html != null) main.innerHTML = html;
    if (view.after) await view.after(arg, params, soft);
    if (!view.noTex) typeset(main);
    hydrateQrefs(main);
    if (soft) window.scrollTo(0, y); else if (changed) { window.scrollTo(0, 0); main.focus({ preventScroll: true }); }
  } catch (e) {
    if (seq !== renderSeq) return;
    main.innerHTML = `<div class="wrap"><div class="empty"><span class="hand">出了点小问题</span>${esc(e.message)}<div style="margin-top:14px"><button class="btn" onclick="route()">重试</button></div></div></div>`;
  }
}
window.addEventListener('hashchange', () => { if (location.hash !== VHASH) { VHASH = location.hash; closePop(); route(); } });
const go = (h) => { setHash(h.replace(/^#?/, '#')); closePop(); route(); };

// ---------- 题卡 ----------
function optCols(opts) {
  const vals = Object.values(opts || {});
  const len = Math.max(0, ...vals.map(v => String(v).replace(/\\[a-z]+|[${}^_]/gi, '').length));
  return len > 26 ? 'c1' : len > 11 ? 'c2' : '';
}
function qMeta(it) {
  const out = [];
  if (it.custom) out.push(['语文', '地理'].includes(it.subject) && it.block ? `<span class="chip" title="${esc(it.block)}">${esc(cutStem(it.block.replace(/^[《【]|[》】]$/g, ''), 22))}</span>` : `<span class="chip">我的题本 · ${esc(it.subject)}</span>`);
  if (it.origin_kind === '高考真题') out.push(`<span class="chip gk">${esc(it.origin)}</span>`);
  else if (it.origin && it.origin !== '未注明' && !it.custom) out.push(`<span class="tag">${esc(it.origin)}</span>`);
  
  if (it.uncertain && it.uncertain.length) out.push('<span class="chip warn" title="提取时有不确定的字">待复核</span>');
  if (it.edited) out.push('<span class="chip">已修改</span>');
  return out.join('');
}
function qcard(it, o = {}) {
  const st = it.last ? resKind(it.last.result) : (it.my_status ? resKind(it.my_status) : '');
  const kps = (it.kp || []).map(k => `<a class="chip" href="#/bank?kp=${encodeURIComponent(k.id)}" title="${esc(k.id)}">${esc(k.name)}</a>`).join('');
  const where = it.custom ? esc(it.block || '学习文件夹') : `${esc(it.book_name)} · ${esc(it.material)}${it.page ? ` · P${esc(it.page)}` : ''}`;
  return `<article class="card q ${o.compact ? 'compact' : ''} ${st ? 'done-' + st : ''}" data-q="${esc(it.id)}">
    <div class="q-head">${o.idx ? `<span class="no">${o.idx}</span>` : ''}<span class="type">${esc(it.type)}</span><span class="sep"></span>${dots(it.difficulty)}<span class="sep"></span><span>${where}</span>${qMeta(it)}
      <span class="right">${it.last ? mark(it.last.result) : it.my_status ? mark(it.my_status) : ''}</span></div>
    ${o.reason ? `<div class="reason">${arrowNote(o.reason)}</div>` : ''}
    ${ctxHTML(it)}<div class="q-stem">${tex(it.stem)}</div>
    ${Object.keys(it.options || {}).length ? `<div class="q-opts ${optCols(it.options)}">${Object.entries(it.options).map(([k, v]) => `<div><b>${esc(k)}.</b><span>${tex(v)}</span></div>`).join('')}</div>` : ''}
    ${it.figures && it.figures.length && !o.compact ? `<div class="q-figs">${it.figures.map(f => `<img loading="lazy" src="${esc(f)}" alt="题图" data-zoom>`).join('')}</div>` : ''}
    ${it.figures && it.figures.length && o.compact ? `<div class="tag" style="margin-top:6px">含 ${it.figures.length} 张图</div>` : ''}
    <div class="slot-ans"></div><div class="slot-rec"></div>
    <div class="q-foot"><div class="kps">${kps}</div><div class="acts">
      <button class="icon-btn" data-act="q-ans" title="看答案">${ic('eye')}</button>
      <button class="icon-btn" data-act="q-rec" title="记录对错">${ic('check')}</button>
      <button class="icon-btn ${it.star ? 'on' : ''}" data-act="q-star" title="收藏">${ic('star')}</button>
      <button class="icon-btn ${it.in_basket ? 'on' : ''}" data-act="q-bask" title="${it.in_basket ? '移出练习篮' : '加入练习篮'}">${ic(it.in_basket ? 'check' : 'plus')}</button>
      <button class="icon-btn" data-act="q-ai" title="问豆包"><span class="spark sm"></span></button>
      <a class="icon-btn" href="#/q/${encodeURIComponent(it.id)}" title="详情">${ic('arrow')}</a>
    </div></div></article>`;
}
async function getQ(id, force = false) {
  if (!force && S.qcache.has(id)) return S.qcache.get(id);
  const d = await api('/api/q/' + encodeURIComponent(id));
  S.qcache.set(id, d);
  return d;
}
// “（材料同上题）”的题：把前一道题的材料折叠显示在题干上面
function ctxHTML(d, open = false) {
  if (!d || !d.ctx || !d.ctx.stem) return '';
  return `<details class="q-ctx" ${open ? 'open' : ''}><summary>材料（同上题 <a href="#/q/${encodeURIComponent(d.ctx.id)}">${esc(d.ctx.id.replace(/^MY-/, ''))}</a>）</summary><div class="md">${tex(d.ctx.stem)}</div></details>`;
}
function ansHTML(d) {
  return `<div class="ans"><div class="a-key">答案：<span style="font-family:var(--serif)">${tex(d.answer || '（无）')}</span></div>
    ${d.explanation ? `<div>${tex(d.explanation)}</div>` : ''}
    ${(d.explanation_figures || []).map(f => `<img loading="lazy" src="${esc(f)}" alt="解析图" data-zoom>`).join('')}
    ${d.my_answer ? `<div class="traps">当时：${esc(d.my_answer)}</div>` : ''}
    ${d.traps && d.traps.length ? `<div class="traps">易错：${d.traps.map(esc).join('；')}</div>` : ''}
    ${d.value_note ? `<div class="tag" style="margin-top:6px">${esc(d.value_note)}</div>` : ''}</div>`;
}
async function toggleAns(card) {
  const slot = $('.slot-ans', card);
  if (slot.innerHTML) { slot.innerHTML = ''; return; }
  slot.innerHTML = '<div class="skel" style="height:60px;margin-top:12px"></div>';
  try { const d = await getQ(card.dataset.q); slot.innerHTML = ansHTML(d); typeset(slot); } catch (e) { slot.innerHTML = ''; fail(e); }
}
function recHTML(sel = '') {
  const errs = S.meta.errors.map(e => `<button class="chip" data-act="rec-err" data-v="${esc(e)}">${esc(e)}</button>`).join('');
  return `<div class="rec-pop"><div class="rec-btns">
      <button class="ok ${sel === '对' ? 'on' : ''}" data-act="rec-res" data-v="对">${mark('对')}做对了</button>
      <button class="half ${sel === '半对' ? 'on' : ''}" data-act="rec-res" data-v="半对">${mark('半对')}半对</button>
      <button class="bad ${sel === '错' ? 'on' : ''}" data-act="rec-res" data-v="错">${mark('错')}做错了</button></div>
    <div class="rec-more" ${sel && sel !== '对' ? '' : 'hidden'}><div class="small muted" style="margin-bottom:6px">错在哪里？</div><div class="errs">${errs}</div>
      <input class="input" style="margin-top:10px" placeholder="写一句备注（可选）" data-rec-note>
      <div class="row end" style="margin-top:10px"><button class="btn sm ghost" data-act="rec-cancel">取消</button><button class="btn sm primary" data-act="rec-save">记下来</button></div></div></div>`;
}
function toggleRec(card) {
  const slot = $('.slot-rec', card);
  slot.innerHTML = slot.innerHTML ? '' : recHTML();
}
async function saveRec(card, result, err, note) {
  try {
    const r = await api('/api/attempt', { method: 'POST', body: { qid: card.dataset.q, result, error_type: err || '', note: note || '' } });
    $('.slot-rec', card).innerHTML = '';
    card.classList.remove('done-ok', 'done-bad', 'done-half');
    card.classList.add('done-' + resKind(result));
    $('.q-head .right', card).innerHTML = mark(result, true);
    const st = Object.entries(r.state || {}).map(([k, v]) => `${esc(kpName(k))}：${esc(v ? v.status : '')}`).join('，');
    toast(`${mark(result, true)}<span>已记录。${st}</span>`);
    S.qcache.delete(card.dataset.q);
    softMeta();
  } catch (e) { fail(e); }
}
const kpName = id => { for (const c of S.meta.tree) for (const k of c.kps) if (k.id === id) return k.name; return id; };
const kpInfo = id => { for (const c of S.meta.tree) for (const k of c.kps) if (k.id === id) return { ...k, chapter: c }; return null; };

async function toggleBasket(card, btn) {
  const id = card.dataset.q, on = btn.classList.contains('on');
  try {
    const r = await api('/api/basket', { method: 'POST', body: { op: on ? 'remove' : 'add', ids: [id] } });
    btn.classList.toggle('on', !on); btn.innerHTML = ic(on ? 'plus' : 'check'); btn.title = on ? '加入练习篮' : '移出练习篮';
    S.meta.basket = r.ids; renderNav();
    toast(on ? '已移出练习篮' : `已加入练习篮（${r.ids.length} 题） <a href="#/basket">去组卷</a>`);
  } catch (e) { fail(e); }
}
async function toggleStar(card, btn) {
  const on = btn.classList.contains('on');
  try { await api('/api/mark', { method: 'POST', body: { qid: card.dataset.q, star: !on } }); btn.classList.toggle('on', !on); toast(on ? '已取消收藏' : '已收藏'); } catch (e) { fail(e); }
}

// ---------- 弹出菜单、弹窗 ----------
let popEl = null;
function openPop(anchor, html, onPick) {
  closePop();
  popEl = document.createElement('div');
  popEl.className = 'pop';
  popEl.innerHTML = html;
  document.body.appendChild(popEl);
  const r = anchor.getBoundingClientRect();
  const w = popEl.offsetWidth, hgt = popEl.offsetHeight;
  let left = Math.min(r.left, window.innerWidth - w - 8), top = r.bottom + 6;
  if (top + hgt > window.innerHeight - 8 && r.top - hgt - 6 > 8) top = r.top - hgt - 6;
  popEl.style.left = Math.max(8, left) + 'px'; popEl.style.top = Math.max(8, top) + 'px';
  popEl.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { onPick(b.dataset.v, b); } });
  setTimeout(() => document.addEventListener('click', outside, true), 0);
}
function outside(e) { if (popEl && !popEl.contains(e.target)) closePop(); }
function closePop() { if (popEl) { popEl.remove(); popEl = null; document.removeEventListener('click', outside, true); } }
function modal(html, cls = '') {
  const bg = document.createElement('div');
  bg.className = 'modal-bg ' + cls;
  bg.innerHTML = cls.includes('zoom') ? html : `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]') || cls.includes('zoom')) bg.remove(); });
  $('#layer').appendChild(bg);
  typeset(bg);
  return bg;
}
const closeModals = () => $$('#layer .modal-bg').forEach(m => m.remove());

// ---------- markdown（含 [[Q:题号]] 题卡和公式保护） ----------
function md(src) {
  if (!src) return '';
  const keep = [];
  const hold = s => `\u0000${keep.push(s) - 1}\u0000`;
  let t = String(src).replace(/\r/g, '');
  t = t.replace(/```([\s\S]*?)```/g, (_, c) => hold(`<pre><code>${esc(c.replace(/^\w*\n/, ''))}</code></pre>`));
  // 公式里写成 \入、\热 这种中文“命令”会让 MathJax 报错，改成 \text{入}
  const fx = m => esc(m.replace(/\\([\u4e00-\u9fff]+)/g, '\\text{$1}'));
  t = t.replace(/\$\$([\s\S]+?)\$\$/g, (m) => hold(fx(m)));
  t = t.replace(/\\\[([\s\S]+?)\\\]/g, (m) => hold(fx(m)));
  t = t.replace(/\$(?!\s)([^$\n]+?)\$/g, (m) => hold(fx(m)));
  t = t.replace(/\\\((.+?)\\\)/g, (m) => hold(fx(m)));
  t = t.replace(/\[\[QUIZ:(\d+)\]\]/g, (_, id) => hold(`<a class="btn sm primary qz-link" href="#/quiz/${id}">开始答题 →</a>`));
  t = t.replace(/\[\[Q:([^\]\s]+)\]\]/g, (_, id) => hold(`<span class="qref-ph" data-id="${esc(id)}"></span>`));
  t = esc(t);
  const inline = s => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((#[^)\s]+|https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const lines = t.split('\n');
  let out = '', list = null, para = [], li = null, gap = false;
  const flushP = () => { if (para.length) { out += `<p>${inline(para.join('<br>'))}</p>`; para = []; } };
  const flushLi = () => { if (li) { out += `<li>${li.map(inline).join('<br>')}</li>`; li = null; } };
  const flushL = () => { flushLi(); if (list) { out += `</${list}>`; list = null; } gap = false; };
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    let m;
    // 空行不马上结束列表：下一行如果还是同类列表项，或是缩进的补充说明，就接着放进列表里（编号不会每项都从 1 开始）
    if (/^\s*$/.test(ln)) { flushP(); if (list) gap = true; continue; }
    if (list && li && /^\s{2,}\S/.test(ln) && !/^\s*([-*•]|\d+[.、)])\s+/.test(ln)) { li.push(ln.trim()); gap = false; continue; }
    if ((m = ln.match(/^(#{1,4})\s+(.*)$/))) { flushP(); flushL(); out += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(ln)) { flushP(); flushL(); out += '<hr>'; continue; }
    if (/^\|.*\|\s*$/.test(ln) && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flushP(); flushL();
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
      out += '<table><thead><tr>' + cells(ln).map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>';
      i += 2;
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) { out += '<tr>' + cells(lines[i]).map(c => `<td>${c}</td>`).join('') + '</tr>'; i++; }
      i--; out += '</tbody></table>'; continue;
    }
    if ((m = ln.match(/^&gt;\s?(.*)$/))) { flushP(); flushL(); out += `<blockquote>${inline(m[1])}</blockquote>`; continue; }
    if ((m = ln.match(/^\s*([-*•]|\d+[.、)])\s+(.*)$/))) {
      flushP();
      const tag = /\d/.test(m[1]) ? 'ol' : 'ul', n = parseInt(m[1], 10);
      if (list !== tag) { flushL(); out += tag === 'ol' && n > 1 ? `<ol start="${n}">` : `<${tag}>`; list = tag; }
      flushLi(); li = [m[2]]; gap = false; continue;
    }
    if (list && li && !gap) { li.push(ln.trim()); continue; }  // 列表项下一行没缩进：也算这一项的补充
    flushL(); para.push(ln);
  }
  flushP(); flushL();
  return out.replace(/\u0000(\d+)\u0000/g, (_, n) => keep[+n]);
}
// 截短题干时不要切在公式中间（否则会露出半个 $）
function cutStem(t, n) {
  if (t.length <= n) return t;
  let c = t.slice(0, n);
  if ((c.match(/\$/g) || []).length % 2) c = c.slice(0, c.lastIndexOf('$'));
  return c + '…';
}
async function hydrateQrefs(root) {
  const phs = $$('.qref-ph', root).filter(p => !p.dataset.done);
  if (!phs.length) return;
  phs.forEach(p => p.dataset.done = '1');
  const ids = [...new Set(phs.map(p => p.dataset.id))];
  try {
    const r = await api('/api/questions?size=50&ids=' + encodeURIComponent(ids.join(',')));
    const by = Object.fromEntries(r.items.map(it => [it.id, it]));
    phs.forEach(p => {
      const it = by[p.dataset.id];
      if (!it) { p.outerHTML = `<code>${esc(p.dataset.id)}</code>`; return; }
      const a = document.createElement('a');
      a.className = 'qref'; a.href = '#/q/' + encodeURIComponent(it.id); a.dataset.q = it.id;
      a.innerHTML = `<div class="qi"><div class="s">${tex(cutStem(it.stem, 160))}</div><div class="m">${esc(it.type)} · 难度 ${it.difficulty} · ${esc(it.book_name)} · ${esc((it.kp[0] || {}).name || '')}${it.last ? ' · 做过' : ''}</div></div>
        <button class="icon-btn add ${it.in_basket ? 'on' : ''}" data-act="qref-bask" title="加入练习篮">${ic(it.in_basket ? 'check' : 'plus')}</button>`;
      p.replaceWith(a);
      typeset(a);
    });
  } catch (e) { /* 题卡加载失败时保留原文 */ }
  if (window.quizChatButtons) quizChatButtons(root);
}

// ---------- 今日 ----------
VIEWS.today = {
  async render() {
    const m = await loadMeta();
    const s = m.stats, site = m.site, SJ = SUBJ[S.subject] || SUBJ['物理'];
    const h = new Date().getHours();
    const greet = cheer().hello + '，';
    const mode = store.get('tiku-mode', '日常');
    const pct = s.learned ? Math.round(s.mastered / s.learned * 100) : 0;
    const C = 2 * Math.PI * 26;
    return `<div class="wrap">
      <section class="hero">
        <div class="greet">${greet}</div>
        <h1>${esc(site.student)}，今天${esc(S.subject)}<span class="uline">练什么${scribble()}</span>？</h1>
        <div class="motto">${esc(site.motto)}</div>
        <div class="cheer" id="hero-cheer">${cheerHTML(s, false)}</div>
      </section>
      ${site.announcement ? `<div class="notice md">${md(site.announcement)}</div>` : ''}
      ${!s.learned ? `<div class="notice"><b>先告诉我学到哪儿了。</b> 在「知识图谱」里勾选已经学过的章节，推荐就会只出你学过的内容。<div style="margin-top:10px"><a class="btn sm primary" href="#/map?edit=1">去勾选已学范围</a></div></div>` : ''}
      <div class="stats">
        <div class="card stat"><div class="k">连续学习</div><div class="v"><span class="circled">${s.streak}${s.streak ? circ() : ''}</span><small>天</small></div><div class="note">${s.streak >= 3 ? '保持住！' : s.streak ? '' : '今天开个头'}</div></div>
        <div class="card stat"><div class="k">今天已做</div><div class="v">${s.today}<small>题</small></div><div class="note">${s.today >= 10 ? '今日目标达成' : `再做 ${10 - s.today} 题达标`}</div></div>
        <div class="card stat"><div class="k">今天该复习</div><div class="v">${s.due}<small>个知识点</small></div><div class="note">${s.due ? '先把这几个过一遍' : ''}</div></div>
        <div class="card stat"><div class="k">掌握程度</div><div class="row" style="gap:12px;margin-top:2px">
          <svg class="ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" stroke="var(--bg2)"/><circle cx="32" cy="32" r="26" stroke="var(--sage)" stroke-linecap="round" stroke-dasharray="${C * pct / 100} ${C}" transform="rotate(-90 32 32)"/><text x="32" y="37" text-anchor="middle" font-size="15" fill="currentColor" font-family="Georgia,serif">${pct}%</text></svg>
          <div class="small muted">会 ${s.mastered}<br>已学 ${s.learned}</div></div></div>
      </div>
      <div class="card composer-home">
        <textarea id="home-ask" rows="2" placeholder="想让豆包帮你做什么？比如「${esc(SJ.hint)}」"></textarea>
        <div class="row"><span class="small muted"><span class="spark sm" style="vertical-align:-3px"></span> 写好点「复制给豆包」，回到豆包的对话框粘贴发送：挑题、讲题、批改照片、换样式，豆包都能帮你</span><span class="spacer"></span><button class="btn sm accent" data-act="home-ask">${ic('send')}复制给豆包</button></div>
      </div>
      <div class="sugg">${SJ.sugg.map(t => `<button data-act="ask" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="two" style="margin-top:8px">
        <div>
          <h2 class="sec">今日题单 <small>按你的掌握情况挑的，做过的不会再出</small></h2>
          <div class="row" style="margin-bottom:14px"><div class="seg" id="rec-mode">${['日常', '诊断', '提高'].map(x => `<button class="${x === mode ? 'on' : ''}" data-act="rec-mode" data-v="${x}">${x}</button>`).join('')}</div>
            <span class="spacer"></span><button class="btn sm ghost" data-act="rec-more">${ic('refresh')}换一批</button><button class="btn sm" data-act="rec-all">${ic('basket')}全部加入练习篮</button></div>
          <div id="rec" class="qlist"><div class="skel" style="height:120px"></div><div class="skel" style="height:120px"></div></div>
        </div>
        <div>
          <h2 class="sec">本周</h2>
          <div class="card pad" id="week"><div class="skel" style="height:90px"></div></div>
          <h2 class="sec">该补的知识点</h2>
          <div class="card pad" id="weak"><div class="skel" style="height:80px"></div></div>
          <div id="guide"></div>
          <h2 class="sec">配合豆包</h2>
          <div class="card pad small" id="study"><div>拍作业让豆包<b>整理进题库</b>、<b>批改</b>，把错题<b>讲成能动的网页</b>，平台<b>换样式</b>，都在豆包里说一句。</div><div class="muted" style="margin:6px 0 10px">做完题点「交给豆包」，作答才会记进题库。</div><button class="btn sm accent" data-act="henji-export">交给豆包</button></div>
        </div>
      </div></div>`;
  },
  async after() {
    loadRec();
    const [rep, mas, gd] = await Promise.all([api('/api/report?days=7'), api('/api/mastery'), api('/api/guide').catch(() => null)]); const mine = null;
    if (gd && gd.md && $('#guide')) { $('#guide').innerHTML = guideHTML(gd); typeset($('#guide')); }
    const max = Math.max(1, ...rep.days.map(d => d.n));
    const wk = '日一二三四五六';
    $('#week').innerHTML = `<div class="row" style="justify-content:space-between"><div><span style="font:500 26px var(--serif)">${rep.total}</span> <span class="muted small">题 · 对 ${rep.result['对'] || 0} · 错 ${rep.result['错'] || 0}</span></div><a class="btn sm ghost" href="#/log">详情</a></div>
      <div class="bars">${rep.days.map(d => { const dt = new Date(d.day + 'T00:00'); return `<div class="b ${d.day === today() ? 'today' : ''}" title="${d.day}：${d.n} 题"><i style="height:${Math.max(4, d.n / max * 70)}px"><em style="height:${d.n ? d.score / d.n * 100 : 0}%"></em></i>${wk[dt.getDay()]}</div>`; }).join('')}</div>
      <div class="small muted" style="margin-top:6px">柱高是题数，彩色部分是做对的比例。</div>`;
    const weak = [...mas.groups['不会'].map(k => [k, '不会']), ...mas.groups['不稳'].map(k => [k, '不稳'])].slice(0, 8);
    $('#weak').innerHTML = weak.length ? `<ul class="weak" style="margin:0;padding-left:0;list-style:none">${weak.map(([k, s]) => `<li class="row" style="gap:8px;flex-wrap:nowrap"><span class="kp s-${s}" style="border:0;background:none;padding:0">${esc(kpName(k))}</span><span class="spacer"></span><a class="btn sm ghost" href="#/bank?kp=${k}&hide_done=1">去练</a></li>`).join('')}</ul>`
      : `<div class="muted">${S.meta.stats.attempts ? '暂时没有薄弱点，继续保持。' : '做几道题之后，这里会列出最该补的知识点。'}</div>`;
    if (mine) {
      const subs = Object.entries(mine.subjects);
      $('#study').innerHTML = subs.length ? `<div>已从学习文件夹导入 ${subs.reduce((a, [, n]) => a + n, 0)} 道题：</div><div class="row" style="margin:8px 0">${subs.map(([s, n]) => `<a class="chip" href="#/mine?subject=${encodeURIComponent(s)}">${esc(s)} ${n}</a>`).join('')}</div>`
        : '<div class="muted">还没有找到学习文件夹里的题目。</div>';
    }
  },
};
function guideHTML(gd) {
  return `<h2 class="sec">${esc(gd.title || S.subject + '学习指南')}</h2><div class="card pad guide"><div class="md guide-body">${md(gd.md)}</div>
    <div class="row end" style="margin-top:8px"><button class="btn sm ghost" data-act="guide-more">展开全文</button></div></div>`;
}
let recSeed = store.get('tiku-rec-seed', today());
async function loadRec() {
  const box = $('#rec');
  if (!box) return;
  const mode = store.get('tiku-mode', '日常');
  try {
    const r = await api(`/api/recommend?n=8&mode=${encodeURIComponent(mode)}&seed=${encodeURIComponent(recSeed)}`);
    if (r.error) { box.innerHTML = `<div class="empty card"><span class="hand">${r.error.includes('已学') ? '先设一下已学范围' : '暂时没有题'}</span>${esc(r.error)}<div style="margin-top:12px"><a class="btn sm primary" href="#/map?edit=1">设置已学范围</a></div></div>`; return; }
    box.dataset.ids = r.items.map(i => i.id).join(',');
    box.innerHTML = r.items.length ? r.items.map((it, i) => qcard(it, { compact: true, idx: i + 1, reason: it.reason })).join('') + (r.rest ? `<div class="small muted">还有 ${r.rest} 个知识点排在后面，做完这批再推。</div>` : '')
      : `<div class="empty card"><span class="hand">这一类都练过了</span>换一种模式，或者在知识图谱里多勾一些已学章节。</div>`;
    typeset(box);
  } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; }
}

// ---------- 题库 ----------
const BANK_KEYS = ['q', 'kp', 'book', 'type', 'origin', 'material', 'status', 'dmin', 'dmax', 'gd', 'unc', 'hide_done', 'sort'];
const STATUS = { '': '全部', undone: '没做过', done: '做过', wrong: '做错过', right: '做对过', star: '收藏', basket: '练习篮里' };
function bankQS(p, extra = {}) {
  const u = new URLSearchParams();
  for (const k of BANK_KEYS) { const v = extra[k] !== undefined ? extra[k] : p[k]; if (v) u.set(k, v); }
  return u.toString();
}
function setBank(changes) {
  const p = { ...S.params, ...changes };
  for (const k of Object.keys(p)) if (!p[k]) delete p[k];
  const qs = bankQS(p);
  setHash('#/bank' + (qs ? '?' + qs : ''), true);
  route();
}
VIEWS.bank = {
  async render(_, p) {
    if (!S.meta) await loadMeta();
    const m = S.meta;
    const fb = (key, label, val) => `<button class="fbtn ${val ? 'on' : ''}" data-act="bank-f" data-k="${key}">${esc(val || label)}${ic('chev')}</button>`;
    const kpLabel = p.kp ? (p.kp.includes('.') ? kpName(p.kp) : (m.tree.find(c => c.id === p.kp) || {}).name) : '';
    const dl = p.dmin || p.dmax ? `难度 ${p.dmin || 1}–${p.dmax || 5}` : '';
    const chips = [];
    const add = (k, t) => chips.push(`<span class="chip x">${esc(t)}<button data-act="bank-clear" data-k="${k}" aria-label="去掉">${ic('x')}</button></span>`);
    if (p.q) add('q', '“' + p.q.slice(0, 16) + '”');
    if (p.unc) add('unc', '待复核'); if (p.hide_done) add('hide_done', '隐藏做过的');
    return `<div class="wrap">
      <div class="page-head"><div><div class="eyebrow">${esc(S.subject)} · ${m.stats.total} 道题，挑你该做的</div><h1 class="title">题库</h1></div>
        <div class="row"><button class="btn sm ghost" data-act="add-q">${ic('plus')}补充一道题</button></div></div>
      <form class="card searchbar" data-act="bank-search">${ic('search')}<input id="bank-q" name="q" value="${esc(p.q || '')}" placeholder="搜题干关键词，或粘贴一整段题目找原题…" autocomplete="off" enterkeyhint="search"><button class="btn sm primary">搜索</button></form>
      <div class="filters">
        ${fb('kp', '知识点', kpLabel)}${m.books.length ? fb('book', '册', p.book ? ((m.books.find(b => b.id === p.book) || {}).name || p.book) : '') : ''}${fb('type', '题型', p.type)}${m.origins.length ? fb('origin', '来源', p.origin) : ''}
        ${m.materials.length ? fb('material', '资料', p.material) : ''}${fb('diff', '难度', dl)}${fb('status', '状态', p.status ? STATUS[p.status] : '')}${fb('more', '更多', '')}
      </div>
      <div class="active-f">${chips.join('')}${Object.keys(p).some(k => BANK_KEYS.includes(k) && p[k]) ? '<button class="btn sm ghost" data-act="bank-reset">清空筛选</button>' : ''}</div>
      <div class="result-bar"><div><b id="bank-total">…</b> 题</div>
        <div class="row"><div class="seg">${[['', '默认'], ...(S.subject === '物理' ? [['gk', '真题优先']] : []), ['difficulty', '由易到难'], ['-difficulty', '由难到易'], ['random', '随机']].map(([v, t]) => `<button class="${(p.sort || '') === v ? 'on' : ''}" data-act="bank-sort" data-v="${v}">${t}</button>`).join('')}</div>
        <button class="btn sm" data-act="bank-addall" title="把当前列出的题加入练习篮">${ic('basket')}本页加入练习篮</button></div></div>
      <div id="bank-list" class="qlist"></div>
      <div class="loadmore"><button class="btn" id="bank-more" data-act="bank-more" hidden>加载更多</button></div>
    </div>`;
  },
  async after(_, p) {
    S.bank = { items: [], total: 0, page: 0, loading: false, key: bankQS(p) };
    await loadBank();
    const more = $('#bank-more');
    if (more && 'IntersectionObserver' in window) {
      const ob = new IntersectionObserver(es => { if (es[0].isIntersecting && !more.hidden) loadBank(); }, { rootMargin: '400px' });
      ob.observe(more);
    }
  },
};
async function loadBank() {
  const b = S.bank;
  if (b.loading) return;
  b.loading = true;
  const key = b.key;
  const btn = $('#bank-more');
  if (btn) btn.textContent = '加载中…';
  try {
    const seed = store.get('tiku-seed', 'a');
    const r = await api(`/api/questions?${key}&page=${b.page}&size=20&seed=${seed}`);
    if (key !== S.bank.key) return;
    const list = $('#bank-list');
    if (!list) return;
    $('#bank-total').textContent = r.total;
    if (!r.total) list.innerHTML = `<div class="empty card"><span class="hand">没找到</span>换个关键词，或者去掉几个筛选条件试试。</div>`;
    const html = r.items.map((it, i) => qcard(it, { idx: b.page * 20 + i + 1 })).join('');
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const nodes = [...tmp.children];
    nodes.forEach(n => list.appendChild(n));
    nodes.forEach(n => typeset(n));
    b.items.push(...r.items); b.total = r.total; b.page++;
    if (btn) { btn.hidden = b.items.length >= r.total; btn.textContent = `加载更多（还有 ${r.total - b.items.length} 题）`; }
  } catch (e) { fail(e); } finally { b.loading = false; }
}
function bankFilterPop(btn, k) {
  const m = S.meta, p = S.params;
  const opt = (v, t, on, cnt = '') => `<button class="opt ${on ? 'on' : ''}" data-v="${esc(v)}">${on ? '✓ ' : ''}${esc(t)}${cnt !== '' ? `<span class="cnt">${cnt}</span>` : ''}</button>`;
  if (k === 'kp') {
    const html = `<div class="kp-pick">${opt('', '不限知识点', !p.kp)}${m.tree.map(c => `<details ${p.kp && p.kp.split('.')[0] === c.id ? 'open' : ''}><summary>${esc(c.id)} ${esc(c.name)}<span class="cnt" style="margin-left:auto;color:var(--muted);font-size:12px">${esc(c.book)}</span></summary>
      ${opt(c.id, '整章', p.kp === c.id)}${c.kps.map(x => `<div class="leaf">${opt(x.id, `${x.id.split('.')[1]}. ${x.name}`, p.kp === x.id, x.count)}</div>`).join('')}</details>`).join('')}</div>`;
    openPop(btn, html, v => { closePop(); setBank({ kp: v }); });
  } else if (k === 'book') openPop(btn, opt('', '全部', !p.book) + m.books.map(b => opt(b.id, b.name, p.book === b.id, b.count)).join(''), v => { closePop(); setBank({ book: v }); });
  else if (k === 'type') openPop(btn, opt('', '全部', !p.type) + m.types.map(t => opt(t, t, p.type === t)).join(''), v => { closePop(); setBank({ type: v }); });
  else if (k === 'origin') openPop(btn, opt('', '全部', !p.origin) + m.origins.map(t => opt(t, t, p.origin === t)).join(''), v => { closePop(); setBank({ origin: v }); });
  else if (k === 'material') openPop(btn, opt('', '全部', !p.material) + m.materials.map(t => opt(t, t, p.material === t)).join(''), v => { closePop(); setBank({ material: v }); });
  else if (k === 'status') openPop(btn, Object.entries(STATUS).map(([v, t]) => opt(v, t, (p.status || '') === v)).join(''), v => { closePop(); setBank({ status: v }); });
  else if (k === 'diff') openPop(btn, [['', '', '不限'], ['1', '2', '基础（1–2）'], ['2.5', '3', '中等（2.5–3）'], ['3.5', '4', '较难（3.5–4）'], ['4', '5', '难题（4–5）']]
    .map(([a, b, t]) => `<button class="opt ${(p.dmin || '') === a && (p.dmax || '') === b ? 'on' : ''}" data-v="${a}|${b}">${t}</button>`).join(''),
  v => { closePop(); const [a, b] = v.split('|'); setBank({ dmin: a, dmax: b }); });
  else if (k === 'more') openPop(btn, [['unc', '只看待复核的题'], ['hide_done', '隐藏做过的题']].map(([kk, t]) => opt(kk, t, !!p[kk])).join(''),
    v => { closePop(); setBank({ [v]: p[v] ? '' : '1' }); });
}

// ---------- 题目详情 ----------
VIEWS.q = {
  async render(id) {
    if (!S.meta) await loadMeta();
    const d = await getQ(id, true);
    const where = d.custom ? esc(d.block || '学习文件夹') : `${esc(d.source_book || d.book_name)}${d.page ? ` · 第 ${esc(d.page)} 页` : ''} · ${esc(d.block || '')} ${esc(d.group || '')} ${d.no ? `第 ${esc(d.no)} 题` : ''}`;
    const hist = d.history.length ? d.history.slice().reverse().map(a => `<div class="t">${mark(a.result)}<span>${esc(a.time.slice(0, 10))}</span><span class="muted">${esc(a.error_type || '')}</span><span class="spacer"></span><span class="tag">${esc(a.via || '')}</span></div>`).join('')
      : '<div class="muted small">还没做过这道题。</div>';
    const cards = d.cards.map(c => `<details class="kcard"><summary>${esc(c.name)}<span class="spacer"></span>${ic('chev', '')}</summary><p>${esc(c.summary || '')}</p>
      ${(c.points || []).slice(0, 4).map(pt => `<p><b>${esc(pt.title)}</b>：${tex(pt.text)}</p>`).join('')}${(c.pitfalls || []).length ? `<p class="pit">易错：${c.pitfalls.map(esc).join('；')}</p>` : ''}
      <button class="btn sm ghost" data-act="card" data-v="${esc(c.id)}">看完整讲解</button></details>`).join('');
    return `<div class="wrap">
      <div class="row" style="margin-bottom:14px"><button class="btn sm ghost" onclick="goBack()">← 返回</button><span class="spacer"></span><span class="tag" style="font-family:var(--mono)">${esc(d.id)}</span></div>
      <div class="detail">
        <div>
          <article class="card q sheet" data-q="${esc(d.id)}">
            <div class="q-head"><span class="type">${esc(d.type)}</span><span class="sep"></span>${dots(d.difficulty)}<span class="sep"></span><span>${where}</span>${qMeta(d)}${d.points ? `<span class="tag">${d.points} 分</span>` : ''}
              <span class="right">${d.last ? mark(d.last.result) : ''}</span></div>
            ${ctxHTML(d, true)}<div class="q-stem">${tex(d.stem)}</div>
            ${Object.keys(d.options).length ? `<div class="q-opts ${optCols(d.options)}">${Object.entries(d.options).map(([k, v]) => `<div><b>${esc(k)}.</b><span>${tex(v)}</span></div>`).join('')}</div>` : ''}
            ${d.figures.length ? `<div class="q-figs">${d.figures.map(f => `<img src="${esc(f)}" alt="题图" data-zoom>`).join('')}</div>` : ''}
            <div class="fold no-print"><span class="hand">先自己做一遍，再看答案。</span><button class="btn sm" data-act="q-ans">${ic('eye')}看答案</button><button class="btn sm primary" data-act="q-rec">${ic('check')}记录对错</button></div>
            <div class="slot-ans"></div><div class="slot-rec"></div>
            <div class="q-foot"><div class="kps">${d.kp.map(k => `<a class="chip" href="#/bank?kp=${encodeURIComponent(k.id)}">${esc(k.id)} ${esc(k.name)}</a>`).join('')}</div><div class="acts">
              <button class="icon-btn ${d.mark.star ? 'on' : ''}" data-act="q-star" title="收藏">${ic('star')}</button>
              <button class="icon-btn ${d.in_basket ? 'on' : ''}" data-act="q-bask" title="练习篮">${ic(d.in_basket ? 'check' : 'plus')}</button>
              <button class="icon-btn" data-act="q-ai" title="问豆包"><span class="spark sm"></span></button>
              <button class="icon-btn" data-act="q-edit" title="修改这道题">${ic('pen')}</button></div></div>
          </article>
          ${d.similar.length ? `<h2 class="sec">同类题 <small>同一知识点、难度接近</small></h2><div class="qlist">${d.similar.map(it => qcard(it, { compact: true })).join('')}</div>` : ''}
        </div>
        <div class="grid">
          <div class="card aside-card"><h3>我的记录</h3><div class="timeline">${hist}</div></div>
          <div class="card aside-card"><h3>笔记 <span class="tag" id="note-st"></span></h3><textarea class="textarea ruled" id="q-note" placeholder="写下这道题的思路、坑点……自动保存" style="min-height:110px">${esc(d.mark.note || '')}</textarea></div>
          ${cards ? `<div class="card aside-card"><h3>知识点讲解</h3>${cards}</div>` : ''}
          ${d.dups.length ? `<div class="card aside-card"><h3>其他书里的同一道题</h3>${d.dups.map(x => `<div class="small"><a href="#/q/${encodeURIComponent(x.id)}">${esc(x.book_name)} · ${esc(x.material)}</a></div>`).join('')}</div>` : ''}
        </div>
      </div></div>`;
  },
  after(id) {
    const ta = $('#q-note');
    let t = null;
    if (ta) ta.addEventListener('input', () => {
      clearTimeout(t); $('#note-st').textContent = '…';
      t = setTimeout(async () => { try { await api('/api/mark', { method: 'POST', body: { qid: id, note: ta.value } }); $('#note-st').textContent = '已保存'; } catch (e) { $('#note-st').textContent = '保存失败'; } }, 600);
    });
  },
};
function cardModal(id) {
  const k = kpInfo(id);
  const c = (S.qcache.size && [...S.qcache.values()].flatMap(d => d.cards || []).find(x => x.id === id)) || null;
  const show = (c) => modal(`<div class="eyebrow">${esc(id)} · ${esc(k ? k.chapter.name : '')}</div><h2>${esc(c.name)}</h2><p class="md">${esc(c.summary || '')}</p>
    ${(c.points || []).map(p => `<h4 style="margin:14px 0 4px;font-family:var(--serif)">${esc(p.title)}</h4><div class="md">${tex(p.text)}</div>`).join('')}
    ${(c.formulas || []).length ? `<h4 style="font-family:var(--serif)">公式</h4><div class="md">${c.formulas.map(f => typeof f === 'string' ? tex(f) : `${tex(f.tex ? '$' + f.tex + '$' : '')} ${esc(f.name || f.note || '')}`).join('<br>')}</div>` : ''}
    ${(c.methods || []).map(m => `<h4 style="font-family:var(--serif)">方法：${esc(m.title)}</h4><ol class="md">${(m.steps || []).map(s => `<li>${tex(s)}</li>`).join('')}</ol>`).join('')}
    ${(c.pitfalls || []).length ? `<div class="notice" style="margin:14px 0 0"><b class="pen" style="font-size:17px">易错</b><ul class="md">${c.pitfalls.map(p => `<li>${tex(p)}</li>`).join('')}</ul></div>` : ''}
    ${c.exam ? `<p class="small muted">考法：${esc(c.exam)}</p>` : ''}
    ${c.example && c.example.tag ? `<p class="small">典型题：<a href="#/q/${encodeURIComponent('MY-' + c.example.tag)}" data-close>${esc(c.example.tag)}</a>${c.example.why ? ' — ' + esc(c.example.why) : ''}</p>` : ''}
    ${c.by ? '<p class="small muted">这张卡片由 AI 编写，没有经过老师逐条审核。</p>' : ''}
    <div class="row end"><a class="btn" href="#/bank?kp=${encodeURIComponent(id)}&hide_done=1" data-close>练这个知识点</a><button class="btn primary" data-close>好的</button></div>`);
  if (c) return show(c);
  api('/api/kpcard/' + encodeURIComponent(id)).then(show).catch(fail);
}
function editModal(d) {
  const opts = Object.entries(d.options || {});
  while (opts.length < 4 && ['单选', '多选'].includes(d.type)) opts.push([String.fromCharCode(65 + opts.length), '']);
  const bg = modal(`<h2>修改这道题</h2><div class="grid">
    <label class="f">题干<textarea class="textarea" name="stem" style="min-height:140px">${esc(d.stem)}</textarea></label>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr))" id="ed-opts">${opts.map(([k, v]) => `<label class="f">选项 ${esc(k)}<input class="input" data-opt="${esc(k)}" value="${esc(v)}"></label>`).join('')}</div>
    <div class="grid" style="grid-template-columns:1fr 1fr 1fr"><label class="f">答案<input class="input" name="answer" value="${esc(d.answer)}"></label>
      <label class="f">题型<select class="select" name="type">${[...new Set(['单选', '多选', '计算', '实验', '填空', '简答', '其他', d.type].filter(Boolean))].map(t => `<option ${t === d.type ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="f">难度（1–5）<input class="input" name="difficulty" type="number" min="1" max="5" step="0.5" value="${esc(d.difficulty)}"></label></div>
    <label class="f">知识点编号（用逗号隔开，如 ${S.subject === '语文' ? 'Y3.2, Y3.4' : S.subject === '地理' ? 'D1.4, D2.1' : 'K11.4, K11.5'}）<input class="input" name="kp" value="${esc(d.kp.map(k => k.id).join(', '))}"></label>
    <label class="f">解析<textarea class="textarea" name="explanation" style="min-height:120px">${esc(d.explanation || '')}</textarea></label></div>
    <div class="row end">${d.edited ? '<button class="btn ghost" data-act="ed-revert">撤销所有修改</button>' : ''}<span class="spacer"></span><button class="btn ghost" data-close>取消</button><button class="btn primary" data-act="ed-save">保存</button></div>`);
  bg.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    e.stopPropagation();
    const body = a.dataset.act === 'ed-revert' ? { revert: true } : (() => {
      const f = {}; const g = n => $(`[name=${n}]`, bg).value;
      f.stem = g('stem'); f.answer = g('answer'); f.type = g('type'); f.difficulty = parseFloat(g('difficulty')) || d.difficulty; f.explanation = g('explanation');
      f.kp = g('kp').split(/[,，\s]+/).filter(Boolean);
      const o = {}; $$('[data-opt]', bg).forEach(i => { if (i.value.trim()) o[i.dataset.opt] = i.value.trim(); }); f.options = o;
      return { fields: f };
    })();
    try { await api('/api/q/' + encodeURIComponent(d.id) + '/edit', { method: 'POST', body }); bg.remove(); S.qcache.delete(d.id); toast('已保存'); route(true); } catch (err) { fail(err); }
  });
}
function addQModal() {
  const bg = modal(`<h2>补充一道题</h2><p class="muted small" style="margin-top:-6px">作业里库中没有的题，可以记在这里，之后也能推荐、记录对错。</p><div class="grid">
    <label class="f">学科<select class="select" name="subject">${['物理', '语文', '地理', '数学', '化学', '英语', '生物'].map(s => `<option ${s === S.subject ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="f">题干（公式用 $…$）<textarea class="textarea" name="stem" style="min-height:120px"></textarea></label>
    <div class="grid" style="grid-template-columns:1fr 1fr"><label class="f">题型<select class="select" name="type">${['单选', '多选', '计算', '实验', '填空', '简答'].map(t => `<option>${t}</option>`).join('')}</select></label>
      <label class="f">知识点编号（物理 K11.4 / 语文 Y3.2 / 地理 D1.4）<input class="input" name="kp"></label></div>
    <label class="f">答案<input class="input" name="answer"></label><label class="f">解析<textarea class="textarea" name="explanation"></textarea></label></div>
    <div class="row end"><button class="btn ghost" data-close>取消</button><button class="btn primary" data-act="nq-save">保存</button></div>`);
  bg.addEventListener('click', async e => {
    if (!e.target.closest('[data-act=nq-save]')) return;
    const g = n => $(`[name=${n}]`, bg).value;
    try {
      const r = await api('/api/questions/new', { method: 'POST', body: { subject: g('subject'), stem: g('stem'), type: g('type'), kp: g('kp').split(/[,，\s]+/).filter(Boolean), answer: g('answer'), explanation: g('explanation'), source: '网站补充 ' + today() } });
      bg.remove(); toast('已加入题库'); go('#/q/' + encodeURIComponent(r.id));
    } catch (err) { fail(err); }
  });
}

// ---------- 知识图谱 ----------
// 两种看法：星图（从当前学科向外发散：册/板块 → 章 → 知识点）和列表。星图可拖动、缩放，点章节展开。
const MG = { R1: 150, R2: 300, R3: 480, RO: 668, H: 790 };
const pol = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
const f1 = n => Math.round(n * 10) / 10;
const P = (a, r) => pol(a, r).map(f1).join(' ');
function mapLayout(tree) {
  const books = [];
  for (const c of tree) { const b = c.book.split(' ')[0]; let g = books.find(x => x.name === b); if (!g) books.push(g = { id: 'B' + books.length, name: b, cs: [] }); g.cs.push(c); }
  const leaves = tree.reduce((s, c) => s + c.kps.length, 0), gC = 1.4, gB = 3;
  const step = Math.PI * 2 / (leaves + tree.length * gC + books.length * gB);
  let a = -Math.PI / 2;
  const L = { books, ch: {}, kp: {}, step };
  for (const b of books) {
    a += step * gB / 2; b.a0 = a;
    for (const c of b.cs) {
      a += step * gC / 2; const c0 = a;
      for (const k of c.kps) { L.kp[k.id] = { a: a + step / 2, k, c, b }; a += step; }
      L.ch[c.id] = { a: (c0 + a) / 2, c, b };
      a += step * gC / 2;
    }
    b.a1 = a; b.a = b.cs.reduce((s, c) => s + L.ch[c.id].a, 0) / b.cs.length;
    a += step * gB / 2;
  }
  return L;
}
// 24 小时表盘：0 点在正下方，6 点在左，12 点在正上方，18 点在右
const clockA = mins => Math.PI / 2 + mins / 1440 * Math.PI * 2;
function celestSVG() {
  const c = cheer(), a = clockA(c.mins), [x, y] = pol(a, MG.RO + 24).map(f1), [tx, ty] = pol(a, MG.RO + 74).map(f1);
  const body = c.day
    ? `<g class="rays">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => { const t = i * Math.PI / 4; return `<line class="sun-r" x1="${f1(x + Math.cos(t) * 16)}" y1="${f1(y + Math.sin(t) * 16)}" x2="${f1(x + Math.cos(t) * 22)}" y2="${f1(y + Math.sin(t) * 22)}"/>`; }).join('')}</g><circle class="sun-c" cx="${x}" cy="${y}" r="11"/>`
    : `<path class="moon-c" transform="translate(${x} ${y}) rotate(-25)" d="M0 -12A12 12 0 1 0 0 12A8.5 12 0 1 1 0 -12Z"/>` +
      [[-24, -10, 1.6], [20, -18, 1.2], [16, 16, 1.4]].map(([dx, dy, r]) => `<circle class="moon-c" cx="${f1(x + dx)}" cy="${f1(y + dy)}" r="${r}" opacity=".8"/>`).join('');
  return `<title>现在 ${c.time}，${c.day ? '白天' : '夜里'}。点一下切换深浅色</title><circle class="hit" cx="${x}" cy="${y}" r="28"/>${body}<text class="clock-t" x="${tx}" y="${ty}" text-anchor="middle" dy=".35em">${c.time}</text>`;
}
function cheerHTML(stats, hello = true) {
  const c = cheer(stats);
  return `${ic(c.day ? 'sun' : 'moon')}<span>${hello ? esc(c.hello) + '，' : ''}${esc(c.text)}</span>`;
}
// 每半分钟：太阳/月亮挪到现在的时刻，换一句鼓励的话
function mapClock() {
  const cel = $('#mcel'); if (cel) cel.innerHTML = celestSVG();
  const ch = $('#mcheer'); if (ch) ch.innerHTML = cheerHTML(S.mapStats);
  const ch2 = $('#mcheer2'); if (ch2) ch2.innerHTML = cheerHTML(S.mapStats);
  const hc = $('#hero-cheer'); if (hc) hc.innerHTML = cheerHTML(S.meta && S.meta.stats, false);
}
// 手绘感的圆：半径加几组正弦扰动，画一次就好（以前用 SVG 噪声滤镜，每次重画都要重新算）
function wobbleCircle(r) {
  const pts = [];
  for (let i = 0; i <= 96; i++) {
    const a = i / 96 * Math.PI * 2 + .05 * Math.sin(i * .9), d = r + 1.1 * Math.sin(a * 3 + 1) + .7 * Math.sin(a * 7 + 2) + .5 * Math.sin(a * 13);
    pts.push(`${f1(Math.cos(a) * d)} ${f1(Math.sin(a) * d)}`);
  }
  return 'M' + pts.join('L');
}
const lkPath = (a1, r1, a2, r2) => { const m = (r1 + r2) / 2; return `M${P(a1, r1)}C${P(a1, m)} ${P(a2, m)} ${P(a2, r2)}`; };
function rOrient(a, r, rot = 0) {
  const deg = a * 180 / Math.PI, left = Math.cos(a + rot) < -1e-6, [x, y] = pol(a, r).map(f1);
  return [`translate(${x} ${y}) rotate(${f1(left ? deg + 180 : deg)})`, left ? 'end' : 'start'];
}
function rText(a, r, txt, cls) {
  const [tf, anchor] = rOrient(a, r);
  return `<text class="${cls}" data-a="${a.toFixed(5)}" data-r="${r}" transform="${tf}" text-anchor="${anchor}" dy=".34em">${esc(txt)}</text>`;
}
// 整张图转了以后，把左半边的字重新翻正
function mapOrient(rotDeg) {
  const rot = (rotDeg || 0) * Math.PI / 180;
  $$('#mv text[data-a]').forEach(t => { const [tf, an] = rOrient(+t.dataset.a, +t.dataset.r, rot); t.setAttribute('transform', tf); t.setAttribute('text-anchor', an); });
}
function arcD(a0, a1, r, rev) {
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return rev ? `M${P(a1, r)}A${r} ${r} 0 ${large} 0 ${P(a0, r)}` : `M${P(a0, r)}A${r} ${r} 0 ${large} 1 ${P(a1, r)}`;
}
function chStat(c) {
  const lr = c.kps.filter(k => k.learned), n = s => lr.filter(k => k.status === s).length;
  const st = !lr.length ? 'unl' : n('不会') ? '不会' : n('不稳') ? '不稳' : lr.length === c.kps.length && n('会') === lr.length ? '会' : '未测';
  return { lr: lr.length, all: c.kps.length, ok: n('会'), mid: n('不稳'), bad: n('不会'), none: n('未测'), st };
}
function mapSVG(m, td) {
  const L = S.mapL = mapLayout(m.tree), { R1, R2, R3, RO, H } = MG;
  const kps = Object.values(L.kp), learned = kps.filter(x => x.k.learned), ok = learned.filter(x => x.k.status === '会').length;
  const due = kps.filter(x => x.k.learned && x.k.due && x.k.due <= td);
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const out = [];
  // 背景：网格、轨道、刻度、雷达扫描
  out.push(`<rect x="-3000" y="-3000" width="6000" height="6000" fill="url(#mgrid)"/>`);
  for (const r of [R1, R2, R3]) out.push(`<circle class="orbit" r="${r}"/>`);
  out.push(`<circle class="ticks" r="${RO + 14}" stroke-width="7" stroke-dasharray="1 ${f1(2 * Math.PI * (RO + 14) / 180 - 1)}"/>`,
    `<circle class="ticks fine" r="${RO + 14}" stroke-width="3" stroke-dasharray=".6 ${f1(2 * Math.PI * (RO + 14) / 720 - .6)}"/>`,
    `<circle class="ticks hour" r="${RO + 14}" stroke-width="12" stroke-dasharray="1.6 ${f1(2 * Math.PI * (RO + 14) / 24 - 1.6)}"/>`,
    `<path class="dial day" d="${arcD(clockA(390), clockA(1110), RO + 24)}"/>`, `<path class="dial night" d="${arcD(clockA(1110), clockA(390) + Math.PI * 2, RO + 24)}"/>`);
  [0, 6, 12, 18].forEach(h => { const [x, y] = pol(clockA(h * 60), RO + 46); out.push(`<text class="deg" x="${f1(x)}" y="${f1(y)}" text-anchor="middle" dy=".35em">${String(h).padStart(2, '0')}:00</text>`); });
  // 外环：各册的弧和名字
  L.books.forEach(b => {
    const mid = (b.a0 + b.a1) / 2, bottom = Math.sin(mid) > .2;
    out.push(`<path class="bk-arc" d="${arcD(b.a0, b.a1, RO)}"/>`,
      `<path id="bkp-${b.id}" d="${arcD(b.a0, b.a1, bottom ? RO + 13 : RO - 7, bottom)}" fill="none"/>`,
      `<text class="ring-l"><textPath href="#bkp-${b.id}" startOffset="50%" text-anchor="middle">${esc(b.name)}</textPath></text>`);
  });
  // 连线
  let i = 0;
  const lk = [], fl = [];
  L.books.forEach((b, bi) => {
    const d = 120 + bi * 50;
    lk.push(`<path class="lk l0" pathLength="1" d="${lkPath(b.a, 0, b.a, R1)}" data-id="${b.id}" data-bk="${b.id}" style="--d:${d}ms"/>`);
    if (motion) fl.push(`<path class="flow" d="${lkPath(b.a, 30, b.a, R1)}" style="animation-delay:-${bi * .4}s"/>`);
    b.cs.forEach(c => {
      const ch = L.ch[c.id], s = chStat(c), dc = 320 + (i++) * 22;
      lk.push(`<path class="lk l1 ${s.lr ? 'lr' : 'unl'}" pathLength="1" d="${lkPath(b.a, R1, ch.a, R2)}" data-id="${c.id}" data-bk="${b.id}" style="--d:${dc}ms"/>`);
      if (motion && s.lr) fl.push(`<path class="flow" d="${lkPath(b.a, R1, ch.a, R2)}" style="animation-delay:-${(i % 7) * .35}s"/>`);
      c.kps.forEach((k, j) => {
        const a = L.kp[k.id].a, st = k.learned ? k.status : 'unl', isDue = k.learned && k.due && k.due <= td;
        lk.push(`<path class="lk l2 s-${st}" pathLength="1" d="${lkPath(ch.a, R2, a, R3)}" data-id="${k.id}" data-ch="${c.id}" data-bk="${b.id}" style="--d:${dc + 160 + j * 16}ms"/>`);
        if (motion && isDue) fl.push(`<path class="flow due" d="${lkPath(ch.a, R2, a, R3)}"/>`);
      });
    });
  });
  out.push(`<g class="links">${lk.join('')}</g><g class="flows">${fl.join('')}</g>`);
  // 节点：知识点
  const nd = [];
  i = 0;
  for (const b of L.books) for (const c of b.cs) {
    const ch = L.ch[c.id], dc = 320 + (i++) * 22;
    c.kps.forEach((k, j) => {
      const a = L.kp[k.id].a, [x, y] = pol(a, R3).map(f1), st = k.learned ? k.status : 'unl', isDue = k.learned && k.due && k.due <= td;
      const r = f1(3.2 + (k.gk || 0) * .7);
      nd.push(`<g class="nd kp s-${st}${isDue ? ' due' : ''}" data-act="map-kp" data-v="${k.id}" data-id="${k.id}" data-ch="${c.id}" data-bk="${b.id}" data-path="C ${b.id} ${c.id} ${k.id}" style="--d:${dc + 260 + j * 16}ms">
        <title>${esc(k.id + ' ' + k.name)} · ${k.count} 题</title>
        ${isDue ? `<circle class="ping" cx="${x}" cy="${y}" r="7"/>` : ''}<circle class="dot" cx="${x}" cy="${y}" r="${r}"/>
        ${rText(a, R3 + 11, k.name, 'kp-l')}${isDue ? `<text class="due-t" x="${f1(pol(a, R3 - 17)[0])}" y="${f1(pol(a, R3 - 17)[1])}" text-anchor="middle" dy=".35em">复</text>` : ''}</g>`);
    });
  }
  // 节点：章
  i = 0;
  for (const b of L.books) for (const c of b.cs) {
    const ch = L.ch[c.id], s = chStat(c), [x, y] = pol(ch.a, R2).map(f1), dc = 320 + (i++) * 22;
    nd.push(`<g class="nd chn s-${s.st}" data-act="map-ch" data-v="${c.id}" data-id="${c.id}" data-ch="${c.id}" data-bk="${b.id}" data-path="C ${b.id} ${c.id}" style="--d:${dc + 80}ms">
      <title>${esc(c.id + ' ' + c.name)} · 已学 ${s.lr}/${s.all}</title>
      <circle class="track" cx="${x}" cy="${y}" r="11.5"/>
      <circle class="prog" cx="${x}" cy="${y}" r="11.5" pathLength="100" stroke-dasharray="${f1(s.lr / s.all * 100)} 100" transform="rotate(-90 ${x} ${y})"/>
      <circle class="dot" cx="${x}" cy="${y}" r="6.5"/>${rText(ch.a, R2 + 19, c.name, 'ch-l')}</g>`);
  }
  // 节点：册
  L.books.forEach((b, bi) => {
    const [x, y] = pol(b.a, R1).map(f1);
    nd.push(`<g class="nd bkn" data-act="map-book" data-v="${b.id}" data-id="${b.id}" data-bk="${b.id}" data-path="C ${b.id}" style="--d:${120 + bi * 50}ms">
      <circle class="hit" cx="${x}" cy="${y}" r="20"/><circle class="hex" cx="${x}" cy="${y}" r="14"/><circle class="dot" cx="${x}" cy="${y}" r="7"/>
      <text class="bk-l" x="${x}" y="${f1(y + (Math.sin(b.a) > -.3 ? 31 : -24))}" text-anchor="middle">${esc(b.name)}</text></g>`);
  });
  // 中心
  const pl = Math.round(learned.length / kps.length * 100), po = learned.length ? Math.round(ok / learned.length * 100) : 0;
  nd.push(`<g class="nd ctr" data-act="map-center" data-id="C" data-path="C" style="--d:0ms">
    <circle class="core-glow" r="76"/><circle class="ping big" r="46"/><circle class="core" r="46"/>
    <circle class="ring a" r="55" pathLength="100" stroke-dasharray="${pl} 100" transform="rotate(-90)"/><circle class="ring b" r="62" pathLength="100" stroke-dasharray="${po} 100" transform="rotate(-90)"/>
    <path class="hand-c" d="${wobbleCircle(80)}" pathLength="1"/>
    <text class="ctr-t" y="-2" text-anchor="middle">${esc(S.subject)}</text><text class="ctr-s" y="20" text-anchor="middle">${learned.length}/${kps.length}</text></g>`);
  // 热区：每个知识点一条从点到字尾的扇形，相邻的首尾相接，鼠标扫过不会落空；放大后的字也不会抢走鼠标
  const wedge = (a0, a1, r0, r1) => `M${P(a0, r0)}L${P(a0, r1)}A${r1} ${r1} 0 0 1 ${P(a1, r1)}L${P(a1, r0)}A${r0} ${r0} 0 0 0 ${P(a0, r0)}Z`;
  const hz = [];
  for (const b of L.books) for (const c of b.cs) {
    const ch = L.ch[c.id], w = Math.max(.022, 13 / R2);
    hz.push(`<path class="hz hz-ch" d="${wedge(ch.a - w, ch.a + w, R2 - 18, R2 + 24 + c.name.length * 14.5)}" data-act="map-ch" data-v="${c.id}" data-n="${c.id}" tabindex="0" role="button" aria-label="${esc(c.name)}"/>`);
  }
  for (const id in L.kp) {
    const e = L.kp[id], h = L.step / 2;
    hz.push(`<path class="hz hz-kp" d="${wedge(e.a - h, e.a + h, R3 - 14, R3 + 18 + e.k.name.length * 11.5)}" data-act="map-kp" data-v="${id}" data-n="${id}" aria-label="${esc(e.k.name)}"/>`);
  }
  out.push(`<g class="nodes">${nd.join('')}</g>`, `<g class="hits">${hz.join('')}</g>`, `<g class="celest" id="mcel" data-act="map-theme" role="button" aria-label="切换深浅色">${celestSVG()}</g>`);
  return { svg: out.join(''), learned: learned.length, total: kps.length, ok, due: due.length,
    mid: learned.filter(x => x.k.status === '不稳').length, bad: learned.filter(x => x.k.status === '不会').length };
}
function mapList(m, edit, td) {
  const books = [];
  for (const c of m.tree) { const b = c.book.split(' ')[0]; let g = books.find(x => x.b === b); if (!g) books.push(g = { b, cs: [] }); g.cs.push(c); }
  return `<div class="legend"><span><i style="background:var(--ok)"></i>会</span><span><i style="background:var(--mid)"></i>不稳</span><span><i style="background:var(--bad)"></i>不会</span><span><i style="background:var(--none)"></i>未测</span><span><i style="border:1px dashed var(--line2)"></i>未学</span><span class="pen">复 = 今天该复习</span></div>
    ${books.map(g => `<div class="book-grp"><h3>${esc(g.b)}</h3><div class="chap-grid">${g.cs.map(c => {
      const n = c.kps.length, cnt = s => c.kps.filter(k => k.learned && k.status === s).length, lr = c.kps.filter(k => k.learned).length;
      const w = s => (cnt(s) / n * 100).toFixed(1) + '%';
      return `<div class="card chap"><div class="ch-h"><button class="btn sm ghost" style="padding:0;min-height:0;text-align:left;font:inherit" ${edit ? `data-act="map-ch" data-v="${c.id}"` : `onclick="go('#/bank?kp=${c.id}')"`}><span class="nm">${esc(c.name)}</span></button><span class="spacer"></span><span class="id">${esc(c.id)} · 已学 ${lr}/${n}</span></div>
        <div class="meter"><i style="width:${w('会')};background:var(--ok)"></i><i style="width:${w('不稳')};background:var(--mid)"></i><i style="width:${w('不会')};background:var(--bad)"></i><i style="width:${w('未测')};background:var(--none);opacity:.5"></i></div>
        <div class="kps">${c.kps.map(k => `<button class="kp s-${k.learned ? k.status : ''} ${k.learned ? '' : 'unl'} ${k.due && k.due <= td ? 'due' : ''}" data-act="map-kp" data-v="${k.id}" title="${esc(k.id)} · ${k.count} 题">${esc(k.name)}</button>`).join('')}</div></div>`;
    }).join('')}</div></div>`).join('')}`;
}
VIEWS.map = {
  async render(_, p, soft) {
    const m = await loadMeta();
    const edit = p.edit === '1', td = today();
    const view = store.get('tiku-map-view', 'radial');
    if (!soft) { S.mapT = null; S.mapFocus = null; }
    const head = `<div class="page-head"><div><div class="eyebrow">${edit ? '点知识点切换“已学/未学”，点章节整章切换' : view === 'radial' ? `从“${esc(S.subject)}”出发，一层层往外长` : '绿色会了，黄色不稳，红色不会，灰色还没测'}</div><h1 class="title">知识图谱</h1></div>
      <div class="row"><div class="seg"><button class="${view === 'radial' ? 'on' : ''}" data-act="map-view" data-v="radial">星图</button><button class="${view === 'list' ? 'on' : ''}" data-act="map-view" data-v="list">列表</button></div>
      ${edit ? `<button class="btn primary" data-act="map-edit" data-v="0">${ic('check')}完成</button>` : `<button class="btn" data-act="map-edit" data-v="1">${ic('pen')}设置已学范围</button>`}</div></div>`;
    if (view === 'list') return `<div class="wrap ${edit ? 'editing' : ''}" id="map">${head}${mapList(m, edit, td)}</div>`;
    const g = mapSVG(m, td), touch = matchMedia('(pointer: coarse)').matches, th = tikuTheme();
    // 开场“生长”动画四百多个元素一起动，只在第一次打开时放，之后再进来直接显示
    const intro = !soft && !S.mapIntroDone; if (intro) S.mapIntroDone = true;
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    S.mapStats = { due: g.due, bad: g.bad };
    return `<div class="wrap wide ${edit ? 'editing' : ''}" id="map">${head}
      <div class="cheer m-cheer-out" id="mcheer2">${cheerHTML(S.mapStats)}</div>
      <div class="mstage${intro ? ' intro' : ''}${edit ? ' edit' : ''}" id="mstage">
        ${motion ? '<div class="m-sweep" id="msweep" aria-hidden="true"><i></i></div>' : ''}
        <svg viewBox="-${MG.H} -${MG.H} ${MG.H * 2} ${MG.H * 2}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="知识图谱星图：中心是${esc(S.subject)}，向外依次是册、章、知识点">
          <defs><pattern id="mgrid" width="40" height="40" patternUnits="userSpaceOnUse"><path class="mg-l" d="M40 0H0V40"/><circle class="mg-d" cx="0" cy="0" r="1"/></pattern>
            <radialGradient id="mcore"><stop offset="0" stop-color="#F2A27E"/><stop offset=".55" stop-color="#D97757"/><stop offset="1" stop-color="#8E3E22"/></radialGradient>
            <radialGradient id="mglow"><stop offset=".5" stop-color="#E98A62" stop-opacity=".42"/><stop offset="1" stop-color="#E98A62" stop-opacity="0"/></radialGradient></defs>
          <g id="mv">${g.svg}</g></svg>
        <div class="m-hud tl"><div class="m-cap"><span class="spark sm"></span>KNOWLEDGE&nbsp;GRAPH</div>
          <div class="m-big"><b>${g.learned}</b><span>/ ${g.total} 已学</span></div>
          <div class="m-rows"><span class="c-ok">会 ${g.ok}</span><span class="c-mid">不稳 ${g.mid}</span><span class="c-bad">不会 ${g.bad}</span><span class="c-due">今天复习 ${g.due}</span></div>
          <div class="m-zoom">ZOOM <b id="mzoom">1.00×</b></div></div>
        <div class="m-hud tr"><label class="m-search">${ic('search')}<input id="msearch" placeholder="找知识点…" autocomplete="off" enterkeyhint="search"></label>
          <div class="m-btns"><button class="m-theme" data-act="map-theme" aria-label="切换深浅色" title="切换深浅色">${ic(th.eff === 'dark' ? 'moon' : 'sun')}</button><button data-act="map-zoom" data-v="in" aria-label="放大">${ic('plus')}</button><button data-act="map-zoom" data-v="out" aria-label="缩小">${ic('minus')}</button><button data-act="map-zoom" data-v="reset" aria-label="复位">${ic('refresh')}</button><button data-act="map-zoom" data-v="full" aria-label="全屏"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div></div>
        <div class="m-legend"><span><i class="c-ok"></i>会</span><span><i class="c-mid"></i>不稳</span><span><i class="c-bad"></i>不会</span><span><i class="c-none"></i>未测</span><span><i class="c-unl"></i>未学</span></div>
        ${edit ? '<div class="m-edit">编辑已学范围：点知识点切换，点章节整章切换</div>' : ''}
        <div class="m-note"><div class="cheer" id="mcheer">${cheerHTML(S.mapStats)}</div><div class="hint">${touch ? '双指缩放 · 点章节展开' : '拖动 · 滚轮缩放 · 点章节展开 · 点太阳/月亮换深浅色'}</div></div>
        <div class="m-card" id="mcard" hidden></div>
      </div></div>`;
  },
  after(_, p, soft) { mapBind(soft); },
  noTex: true,  // 星图里没有公式，不用让 MathJax 扫一遍上千个节点
};
function mapBind(soft) {
  const st = $('#mstage'); if (!st) return;
  const svg = $('svg', st), g = $('#mv', st);
  const T = S.mapT || (S.mapT = { k: 1, x: 0, y: 0, r: 0 });
  const sw = $('#msweep', st), zEl = $('#mzoom', st);
  let moveT = 0, zoomed = null;
  const apply = () => {
    g.setAttribute('transform', `translate(${f1(T.x)} ${f1(T.y)}) scale(${T.k.toFixed(4)}) rotate(${(T.r || 0).toFixed(2)})`);
    const zz = T.k > 1.7; if (zz !== zoomed) { zoomed = zz; st.classList.toggle('zoomed', zz); }
    if (zEl) zEl.textContent = T.k.toFixed(2) + '×';
    if (sw) {  // 扫描层是普通 HTML 元素，只改 transform，交给合成器
      const s = Math.min(st.clientWidth, st.clientHeight) / (2 * MG.H);
      sw.style.transform = `translate(-50%, -50%) translate(${f1(T.x * s)}px, ${f1(T.y * s)}px) scale(${(s * T.k).toFixed(4)})`;
    }
    // 拖动、缩放、转动的时候先停掉流光、脉冲这些装饰动画，每一帧只画位置变化
    if (!st.classList.contains('moving')) st.classList.add('moving');
    clearTimeout(moveT); moveT = setTimeout(() => st.classList.remove('moving'), 220);
    mapWake();
  };
  S.mapApply = apply; apply();
  // 尺寸变化（转屏、全屏、窗口拉伸）时重新对齐扫描层
  if (S.mapRO) S.mapRO.disconnect();
  S.mapRO = new ResizeObserver(() => { if (st.isConnected) apply(); else S.mapRO.disconnect(); });
  S.mapRO.observe(st);
  // 星图滚出屏幕外（手机上往下翻）时暂停装饰动画
  if (S.mapIO) S.mapIO.disconnect();
  S.mapIO = new IntersectionObserver(es => { for (const e of es) st.classList.toggle('offscreen', !e.isIntersecting); });
  S.mapIO.observe(st);
  st.addEventListener('pointermove', mapWake, { passive: true });
  st.addEventListener('pointerdown', mapWake, { passive: true });
  if (st.classList.contains('intro')) setTimeout(() => st.classList.remove('intro'), 2600);
  const toVB = (cx, cy) => { const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy; return pt.matrixTransform(svg.getScreenCTM().inverse()); };
  const zoomAt = (cx, cy, nk) => { nk = Math.max(.6, Math.min(7, nk)); const q = toVB(cx, cy); T.x = q.x - (q.x - T.x) * nk / T.k; T.y = q.y - (q.y - T.y) * nk / T.k; T.k = nk; apply(); };
  S.mapZoomAt = zoomAt;
  svg.addEventListener('wheel', e => { e.preventDefault(); cancelAnimationFrame(S.mapRaf); clearHov(); closePop(); zoomAt(e.clientX, e.clientY, T.k * Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022))); }, { passive: false });
  const pts = new Map(); let moved = 0, cap = false, hov = null, hovT = 0;
  const nodeOf = t => { const z = t && t.closest && t.closest('.hz'); return z ? $(`.nd[data-id="${z.dataset.n}"]`, svg) : (t && t.closest && t.closest('.nd.bkn, .nd.ctr')) || null; };
  const setHov = n => {
    clearTimeout(hovT);
    if (n === hov) return;
    if (!n) { hovT = setTimeout(() => { hov = null; mapHover(svg, null); }, 160); return; }
    hov = n; mapHover(svg, n);
  };
  const clearHov = () => { clearTimeout(hovT); if (hov) { hov = null; mapHover(svg, null); } };
  S.mapClearHov = clearHov;
  svg.addEventListener('pointerdown', e => { if (!pts.size) { moved = 0; cap = false; } pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); cancelAnimationFrame(S.mapRaf); });
  svg.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') setHov(nodeOf(e.target)); return; }
    if (pts.size === 1) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) {
        if (!cap) { cap = true; try { svg.setPointerCapture(e.pointerId); } catch (_) { /* 已松开 */ } st.classList.add('grabbing'); closePop(); clearHov(); }
        const s = 1 / svg.getScreenCTM().a; T.x += dx * s; T.y += dy * s; apply();
      }
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y);
      const o = [...pts.entries()].find(([id]) => id !== e.pointerId)[1], d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      moved += 20;
      if (d0 > 0) zoomAt((e.clientX + o.x) / 2, (e.clientY + o.y) / 2, T.k * d1 / d0);
    }
    p.x = e.clientX; p.y = e.clientY;
  });
  const up = e => { pts.delete(e.pointerId); if (!pts.size) st.classList.remove('grabbing'); };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') setHov(null); });
  st.addEventListener('click', e => {
    if (moved > 6) { e.stopPropagation(); e.preventDefault(); moved = 0; return; }
    if (!e.target.closest('[data-act], .m-hud, .m-card, input') && S.mapFocus) mapUnfocus();
  }, true);
  svg.addEventListener('keydown', e => { const n = e.target.closest('.hz-ch'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); n.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  const si = $('#msearch');
  si.addEventListener('input', () => mapSearch(svg, si.value.trim()));
  si.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); const hit = $('.nd.kp.match', svg); if (hit) { mapFocus(hit.dataset.ch, hit.dataset.v); si.blur(); } else toast('没找到这个知识点'); }
    if (e.key === 'Escape') { si.value = ''; mapSearch(svg, ''); si.blur(); }
  });
  const card = $('#mcard');
  card.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const c = e.target.closest('.m-kp'), n = c && $(`.nd.kp[data-v="${c.dataset.v}"]`, svg);
    setHov(n || null);
  });
  card.addEventListener('pointerleave', () => setHov(null));
  if (S.mapFocus) mapFocus(S.mapFocus, null, true);
}
// 一段时间没碰星图，就把流光、脉冲、扫描、太阳光芒停下来（长时间开着不再一直占用 CPU/GPU）；一动鼠标就恢复
const MAP_IDLE_MS = 40000;
function mapWake() {
  const st = $('#mstage'); if (!st) return;
  if (st.classList.contains('calm')) st.classList.remove('calm');
  S.mapLastAct = performance.now();
  if (!S.mapIdleT) S.mapIdleT = setTimeout(mapIdleCheck, MAP_IDLE_MS);
}
function mapIdleCheck() {
  S.mapIdleT = 0;
  const st = $('#mstage'); if (!st) return;
  const left = MAP_IDLE_MS - (performance.now() - (S.mapLastAct || 0));
  if (left > 200) { S.mapIdleT = setTimeout(mapIdleCheck, left); return; }
  st.classList.add('calm');
}
// 放大镜：把鼠标下的知识点/章节放大到屏幕上约 19px 的字，越缩小看放得越大
function mapMag(n) {
  const old = S.magEl;
  if (old && old !== n) {
    old.style.transform = ''; old.classList.remove('mag');
    $$('text[data-tf0]', old).forEach(t => { t.setAttribute('transform', t.dataset.tf0); t.setAttribute('text-anchor', t.dataset.an0); delete t.dataset.tf0; });
  }
  S.magEl = n || null;
  if (!n || old === n || !(n.classList.contains('kp') || n.classList.contains('chn'))) return;
  const dot = $('.dot', n), svg = n.ownerSVGElement; if (!dot || !svg) return;
  const x = +dot.getAttribute('cx'), y = +dot.getAttribute('cy');
  const kp = n.classList.contains('kp'), ppu = svg.getScreenCTM().a * (S.mapT ? S.mapT.k : 1);
  const sc = Math.min(4, (kp ? 18 : 20) / ((kp ? 11 : 14) * ppu));
  n.classList.add('mag');
  if (sc < 1.15) return;  // 已经放得够大了，只高亮不放大
  n.parentNode.appendChild(n);  // 放到最上层，不被别的字压住
  // 放大时把字摆成横排，竖着、斜着的字也好认
  const rot = S.mapT ? S.mapT.r || 0 : 0, rr = rot * Math.PI / 180;
  // 能看到的范围：星图框，卡片打开时（宽屏）去掉卡片那一块
  const box = svg.getBoundingClientRect(), card = $('#mcard'), cb = card && !card.hidden && box.width >= 720 ? card.getBoundingClientRect() : null;
  const vL = box.left + 8, vR = (cb ? cb.left : box.right) - 8, db = dot.getBoundingClientRect(), sx = db.left + db.width / 2;
  $$('text[data-a]', n).forEach(t => {
    const a = +t.dataset.a, d = +t.dataset.r - (kp ? MG.R3 : MG.R2);
    let [lx, ly] = pol(a, +t.dataset.r), left = Math.cos(a + rr) < -1e-6;
    // 放大后的字超出框就翻到点的另一边
    const w = t.getComputedTextLength() * ppu * sc + d * ppu * sc;
    const fitR = sx + w <= vR, fitL = sx - w >= vL;
    if ((left && !fitL && fitR) || (!left && !fitR && fitL)) {
      left = !left; const dir = left ? -1 : 1;
      lx = x + dir * d * Math.cos(-rr); ly = y + dir * d * Math.sin(-rr);
    }
    t.dataset.tf0 = t.getAttribute('transform'); t.dataset.an0 = t.getAttribute('text-anchor');
    t.setAttribute('transform', `translate(${f1(lx)} ${f1(ly)}) rotate(${f1(-rot)})`); t.setAttribute('text-anchor', left ? 'end' : 'start');
  });
  requestAnimationFrame(() => { if (S.magEl === n) n.style.transform = `translate(${x}px, ${y}px) scale(${sc.toFixed(3)}) translate(${-x}px, ${-y}px)`; });
}
function mapHover(svg, n) {
  mapMag(n);
  $$('.on', svg).forEach(x => x.classList.remove('on'));
  svg.classList.toggle('hov', !!n);
  if (!n) return;
  const ids = new Set(n.dataset.path.split(' ')), lvl = n.classList.contains('chn') ? 'ch' : n.classList.contains('bkn') ? 'bk' : '';
  $$('[data-id]', svg).forEach(x => { if (ids.has(x.dataset.id) || (lvl && x.dataset[lvl] === n.dataset.id)) x.classList.add('on'); });
}
function mapSearch(svg, q) {
  $$('.match', svg).forEach(x => x.classList.remove('match'));
  svg.classList.toggle('searching', !!q);
  if (!q) return;
  const ql = q.toLowerCase();
  $$('.nd.kp', svg).forEach(n => { const k = S.mapL.kp[n.dataset.v].k; if (k.name.toLowerCase().includes(ql) || k.id.toLowerCase() === ql) n.classList.add('match'); });
  $$('.nd.chn', svg).forEach(n => { if (S.mapL.ch[n.dataset.v].c.name.includes(q)) n.classList.add('match'); });
}
function mapTween(to, done) {
  const T = S.mapT, from = { ...T }, t0 = performance.now();
  cancelAnimationFrame(S.mapRaf);
  const stp = now => {
    let t = Math.min(1, (now - t0) / 700); t = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    T.k = from.k + (to.k - from.k) * t; T.x = from.x + (to.x - from.x) * t; T.y = from.y + (to.y - from.y) * t; T.r = (from.r || 0) + ((to.r ?? from.r ?? 0) - (from.r || 0)) * t;
    S.mapApply && S.mapApply();
    if (t < 1) S.mapRaf = requestAnimationFrame(stp); else if (done) done();
  };
  S.mapRaf = requestAnimationFrame(stp);
}
// 转到 rot（弧度），让聚焦的那一章朝右，文字都变成横排
function mapFit(points, instant, rot = 0, maxK = 0, done = null) {
  const st = $('#mstage'), svg = st && $('svg', st); if (!svg) return;
  const cs = Math.cos(rot), sn = Math.sin(rot);
  points = points.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const s = svg.getScreenCTM().a, W = st.clientWidth / s, card = $('#mcard'), narrow = st.clientWidth < 720;
  const cardH = card && !card.hidden ? (narrow ? card.offsetHeight + 16 : 0) / s : 0, cardW = card && !card.hidden && !narrow ? (card.offsetWidth + 24) / s : 0;
  const Hh = st.clientHeight / s - cardH, Ww = W - cardW;
  const w = Math.max(...xs) - Math.min(...xs) + 90, h = Math.max(...ys) - Math.min(...ys) + 90;
  const k = Math.max(1, Math.min(maxK || (narrow ? 6 : 3.4), Ww / w, Hh / h));
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  // 卡片在右侧（宽屏）或底部（窄屏），图要让开
  let r = rot * 180 / Math.PI;
  const cur = S.mapT.r || 0; r = cur + ((((r - cur) % 360) + 540) % 360 - 180);  // 走最短的方向转
  const to = { k, x: -cx * k - cardW / 2, y: -cy * k - cardH / 2, r };
  const fin = () => { mapOrient(r); if (done) done(); };
  if (instant) { Object.assign(S.mapT, to); S.mapApply(); fin(); } else mapTween(to, fin);
}
function mapFocus(cid, kpId, instant, skipFit) {
  const L = S.mapL, ch = L && L.ch[cid]; if (!ch) return;
  S.mapFocus = cid;
  if (kpId) S.mapSel = kpId; else if (S.mapSel && !(L.kp[S.mapSel] && L.kp[S.mapSel].c.id === cid)) S.mapSel = null;
  const svg = $('#mstage svg');
  $$('.sel', svg).forEach(x => x.classList.remove('sel'));
  svg.classList.add('focus');
  $$(`[data-ch="${cid}"], [data-id="${ch.b.id}"]`, svg).forEach(x => x.classList.add('sel'));
  const c = ch.c, s = chStat(c), td = today(), edit = S.params.edit === '1', all = c.kps.every(k => k.learned);
  const card = $('#mcard');
  card.innerHTML = `<button class="m-x" data-act="map-unfocus" aria-label="关闭">${ic('x')}</button>
    <div class="m-k">${esc(c.id)} · ${esc(c.book)}</div><div class="m-n">${esc(c.name)}</div>
    <div class="m-meter"><i class="c-ok" style="width:${s.ok / s.all * 100}%"></i><i class="c-mid" style="width:${s.mid / s.all * 100}%"></i><i class="c-bad" style="width:${s.bad / s.all * 100}%"></i><i class="c-none" style="width:${s.none / s.all * 100}%"></i></div>
    <div class="m-st">已学 <b>${s.lr}</b>/${s.all} · 会 ${s.ok} · 不稳 ${s.mid} · 不会 ${s.bad}</div>
    <div id="msel">${S.mapSel && !edit ? mapSelHTML(S.mapSel) : ''}</div>
    <div class="m-kps">${c.kps.map(k => `<button class="m-kp s-${k.learned ? k.status : 'unl'}${k.id === S.mapSel ? ' hit' : ''}" data-act="map-kp" data-v="${k.id}"><i></i>${esc(k.name)}${k.learned && k.due && k.due <= td ? '<em>复</em>' : ''}</button>`).join('')}</div>
    <div class="m-acts">${edit ? '' : `<button class="btn sm primary" data-act="map-ch-bank" data-v="${c.id}">${ic('bank')}练这一章</button><button class="btn sm" data-act="map-ch-ai" data-v="${c.id}"><span class="spark sm"></span>让豆包讲讲</button>`}
      <button class="btn sm ghost" data-act="map-ch-learn" data-v="${c.id}">${all ? '整章标为未学' : '整章标为已学'}</button></div>`;
  card.hidden = false; $('#mstage').classList.add('carded'); card.classList.toggle('has-sel', !!(S.mapSel && !edit));
  const pts = [pol(ch.a, MG.R2 - 20)];
  for (const k of c.kps) { const a = L.kp[k.id].a; pts.push(pol(a, MG.R3), pol(a, MG.R3 + 12 + k.name.length * 11)); }
  if (!skipFit) mapFit(pts, instant, -ch.a);
  if (kpId) { const n = $(`.nd.kp[data-v="${kpId}"]`, svg); if (n) { n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 2400); } }
}
function mapGoKp(id) {
  const L = S.mapL, e = L && L.kp[id]; if (!e) return;
  const svg = $('#mstage svg'); if (!svg) return;
  closePop(); if (S.mapClearHov) S.mapClearHov(); else mapHover(svg, null);
  if (S.mapFocus === e.c.id && !$('#mcard').hidden) {
    S.mapSel = id;
    $$('#mcard .m-kp').forEach(b => b.classList.toggle('hit', b.dataset.v === id));
    const box = $('#msel'); if (box) box.innerHTML = mapSelHTML(id);
    $('#mcard').classList.add('has-sel');
  } else mapFocus(e.c.id, id, false, true);
  // 窄屏卡片整体滚动：回到顶上让选中的知识点露出来；宽屏只滚知识点列表
  const card = $('#mcard'), chip = $(`#mcard .m-kp[data-v="${id}"]`), kps = $('#mcard .m-kps');
  if (getComputedStyle(card).overflowY === 'auto') card.scrollTop = 0;
  else if (chip && kps) kps.scrollTop = Math.max(0, chip.offsetTop - kps.offsetTop - kps.clientHeight / 2);
  const a = e.a, len = e.k.name.length * 11, narrow = $('#mstage').clientWidth < 720;
  mapFit([pol(a, MG.R3 - 60), pol(a, MG.R3 + 18 + len)], false, -a, narrow ? 7 : 4.6, () => {
    const n = $(`.nd.kp[data-v="${id}"]`, svg); if (!n) return;
    n.classList.add('flash'); setTimeout(() => n.classList.remove('flash'), 2000);
  });
}
// 卡片里“选中的知识点”：详情和操作都在这里，不再弹出浮层挡住星图
function mapSelHTML(id) {
  const k = kpInfo(id); if (!k) return '';
  const st = k.learned ? k.status : 'unl';
  const info = k.learned ? (k.n ? `做过 ${k.n} 次 · 最近正确率 ${Math.round(k.rate * 100)}%${k.due ? ` · 下次复习 ${esc(k.due)}` : ''}` : '已学，还没测过') : '还没学，不会推荐这个点的题';
  return `<div class="m-sel s-${st}"><div class="m-sel-h"><i></i><span>${esc(id)}</span><b>${esc(k.learned ? k.status || '未测' : '未学')}</b><span class="m-sel-gk" title="高考频度">${'★'.repeat(k.gk || 0)}</span></div>
    <div class="m-sel-n">${esc(k.name)}</div><div class="m-sel-s">${info}<br>题库里 ${k.count} 题</div>
    <div class="m-sel-a"><button class="btn sm primary" data-act="kp-do" data-v="bank" data-k="${esc(id)}">${ic('bank')}练这个点</button>${k.card ? `<button class="btn sm" data-act="kp-do" data-v="card" data-k="${esc(id)}">${ic('eye')}讲解</button>` : ''}<button class="btn sm" data-act="kp-do" data-v="ai" data-k="${esc(id)}"><span class="spark sm"></span>问豆包</button><button class="btn sm ghost" data-act="kp-do" data-v="learn" data-k="${esc(id)}">${k.learned ? '标为未学' : '标为已学'}</button></div></div>`;
}
function kpDo(id, v) {
  const k = kpInfo(id); if (!k) return;
  if (v === 'bank') go(`#/bank?kp=${id}&hide_done=1`);
  else if (v === 'card') cardModal(id);
  else if (v === 'ai') aiAsk(`讲讲「${k.name}」（${id}）的要点和常见坑，再从题库里挑 4 道由易到难的题给我练。`);
  else if (v === 'learn') mapToggle([id], !k.learned);
}
function mapUnfocus() {
  S.mapFocus = null;
  const svg = $('#mstage svg'); if (!svg) return;
  svg.classList.remove('focus'); $$('.sel', svg).forEach(x => x.classList.remove('sel'));
  $('#mcard').hidden = true; $('#mstage').classList.remove('carded');
  const r0 = Math.round((S.mapT.r || 0) / 360) * 360;
  mapTween({ k: 1, x: 0, y: 0, r: r0 }, () => { S.mapT.r = 0; S.mapApply(); mapOrient(0); });
}
function mapBook(bid) {
  const b = S.mapL.books.find(x => x.id === bid); if (!b) return;
  if (S.mapFocus) { S.mapFocus = null; $('#mcard').hidden = true; $('#mstage').classList.remove('carded'); const svg = $('#mstage svg'); svg.classList.remove('focus'); $$('.sel', svg).forEach(x => x.classList.remove('sel')); }
  const pts = [pol(b.a, MG.R1 - 30)];
  for (let a = b.a0; a <= b.a1; a += .04) pts.push(pol(a, MG.R3 + 120));
  pts.push(pol(b.a1, MG.R3 + 120));
  mapFit(pts, false, -b.a);
}
function mapZoom(v) {
  const st = $('#mstage'); if (!st) return;
  if (v === 'reset') return mapUnfocus();
  if (v === 'full') { st.classList.toggle('full'); document.body.classList.toggle('m-full', st.classList.contains('full')); return; }
  const r = st.getBoundingClientRect();
  cancelAnimationFrame(S.mapRaf);
  S.mapZoomAt(r.left + r.width / 2, r.top + r.height / 2, S.mapT.k * (v === 'in' ? 1.4 : 1 / 1.4));
}
async function mapToggle(ids, on) {
  try { await api('/api/progress', { method: 'POST', body: { ids, mode: on ? 'add' : 'remove' } }); await route(true); } catch (e) { fail(e); }
}
function kpPop(btn, id) {
  const k = kpInfo(id);
  openPop(btn, `<div style="padding:8px 10px 4px"><div class="small muted">${esc(id)} · ${esc(k.chapter.name)}</div><div style="font:500 17px var(--serif);margin:2px 0 8px">${esc(k.name)}</div>
    <div class="small">${k.learned ? (k.n ? `做过 ${k.n} 次，最近正确率 ${Math.round(k.rate * 100)}%，状态：<b>${esc(k.status)}</b>${k.due ? `<br>下次复习：${esc(k.due)}` : ''}` : '已学，还没测过') : '还没学（不会推荐这个知识点的题）'}<br><span class="muted">题库里 ${k.count} 题 · 高考频度 ${'★'.repeat(k.gk || 0) || '—'}</span></div></div>
    <button class="opt" data-v="bank">${ic('bank')} 练这个知识点</button>${k.card ? `<button class="opt" data-v="card">${ic('eye')} 看讲解</button>` : ''}
    <button class="opt" data-v="ai"><span class="spark sm"></span> 让豆包讲讲、出几道题</button><button class="opt" data-v="learn">${k.learned ? '标为未学' : '标为已学'}</button>`, v => { closePop(); kpDo(id, v); });
}

// ---------- 练习篮 ----------
VIEWS.basket = {
  async render() {
    if (!S.meta) await loadMeta();
    const [b, ps] = await Promise.all([api('/api/basket'), api('/api/paper')]);
    S.meta.basket = b.ids; renderNav();
    const title = store.get('tiku-paper-title', '') || `${today()} 练习`;
    return `<div class="wrap narrow">
      <div class="page-head"><div><div class="eyebrow">挑好的题都在这里，排好顺序就能打印</div><h1 class="title">练习篮</h1></div>
        <div class="row">${b.ids.length ? '<button class="btn sm ghost" data-act="bk-clear">清空</button>' : ''}</div></div>
      ${b.ids.length ? `<div class="card pad" style="margin-bottom:16px"><div class="grid" style="grid-template-columns:minmax(0,1fr) auto;align-items:end">
        <label class="f">卷名<input class="input" id="pp-title" value="${esc(title)}"></label>
        <div class="row" style="gap:14px"><label class="row small" style="gap:8px;cursor:pointer"><button class="toggle ${store.get('tiku-pp-ans', false) ? 'on' : ''}" data-act="pp-ans" type="button" aria-label="附答案"></button>卷末附答案</label>
        <button class="btn" data-act="pp-make">${ic('print')}生成 PDF（${b.ids.length} 题）</button><button class="btn accent" data-act="qz-basket">${ic('pen')}在线答题</button></div></div></div>
        <div class="grid" id="bk-list">${b.items.map((it, i) => `<div class="bk-item" draggable="true" data-q="${esc(it.id)}"><span class="grip">${ic('grip', '')}</span><span class="n">${i + 1}</span>
          <div class="body"><div class="s">${tex(it.stem)}</div><div class="tag" style="margin-top:4px">${esc(it.type)} · 难度 ${it.difficulty} · ${esc(it.book_name)} · ${esc((it.kp[0] || {}).name || '')}${it.figures.length ? ' · 含图' : ''}</div></div>
          <div class="row" style="gap:0;flex-wrap:nowrap"><button class="icon-btn" data-act="bk-up" title="上移">${ic('up')}</button><button class="icon-btn" data-act="bk-down" title="下移">${ic('down')}</button><button class="icon-btn" data-act="bk-rm" title="移出">${ic('x')}</button></div></div>`).join('')}</div>`
        : `<div class="empty card"><span class="hand">篮子还是空的</span>在题库或今日题单里点 <b>＋</b> 把题放进来，也可以让豆包帮你挑。<div style="margin-top:14px" class="row" style="justify-content:center"><a class="btn primary" href="#/today">看今日题单</a> <button class="btn" data-act="ask" data-v="帮我挑 10 道适合我现在水平的题，放进练习篮">让豆包挑</button></div></div>`}
      <h2 class="sec">出过的卷子 <small><a href="#/quiz">在线答题记录 →</a></small></h2>
      ${ps.papers.length ? `<div class="card pad">${ps.papers.map(x => `<div class="row" style="padding:8px 0;border-bottom:1px dashed var(--line)"><span style="font-family:var(--serif)">${esc(x.title)}</span><span class="tag">${x.ids.length} 题${x.with_answers ? ' · 含答案' : ''} · ${esc(x.created.slice(0, 16).replace('T', ' '))}</span><span class="spacer"></span>
        <a class="btn sm" href="/papers/${encodeURIComponent(x.file)}" target="_blank" rel="noopener">${ic('ext')}打开</a><button class="btn sm ghost" data-act="pp-reuse" data-v="${esc(x.ids.join(','))}">放回练习篮</button></div>`).join('')}</div>` : '<div class="muted small">还没有出过卷子。</div>'}
    </div>`;
  },
  after() {
    const list = $('#bk-list');
    if (!list) return;
    let dragEl = null;
    list.addEventListener('dragstart', e => { dragEl = e.target.closest('.bk-item'); dragEl && dragEl.classList.add('drag'); });
    list.addEventListener('dragover', e => { e.preventDefault(); const t = e.target.closest('.bk-item'); if (!t || !dragEl || t === dragEl) return; const r = t.getBoundingClientRect(); list.insertBefore(dragEl, e.clientY > r.top + r.height / 2 ? t.nextSibling : t); });
    list.addEventListener('dragend', () => { if (dragEl) { dragEl.classList.remove('drag'); dragEl = null; saveOrder(); } });
    const ti = $('#pp-title'); if (ti) ti.addEventListener('input', () => store.set('tiku-paper-title', ti.value));
  },
};
async function saveOrder() {
  const ids = $$('#bk-list .bk-item').map(x => x.dataset.q);
  $$('#bk-list .bk-item .n').forEach((n, i) => n.textContent = i + 1);
  try { await api('/api/basket', { method: 'POST', body: { op: 'order', ids } }); } catch (e) { fail(e); }
}

// ---------- 学习记录 ----------
VIEWS.log = {
  async render(_, p) {
    if (!S.meta) await loadMeta();
    const days = +(p.days || 7);
    const [r, lg] = await Promise.all([api('/api/report?days=' + days), api('/api/log?limit=80')]);
    const tot = r.total || 1, R = r.result;
    const emax = Math.max(1, ...Object.values(r.errors));
    const dmax = Math.max(1, ...r.days.map(d => d.n));
    return `<div class="wrap narrow">
      <div class="page-head"><div><div class="eyebrow">每一笔都算数</div><h1 class="title">学习记录</h1></div>
        <div class="seg">${[7, 30, 90].map(d => `<button class="${d === days ? 'on' : ''}" onclick="go('#/log?days=${d}')">${d} 天</button>`).join('')}</div></div>
      <div class="card pad"><div class="row" style="align-items:baseline"><span style="font:500 34px var(--serif)">${r.total}</span><span class="muted">题</span><span class="spacer"></span>
        <span class="small">${mark('对')} ${R['对'] || 0}　${mark('半对')} ${R['半对'] || 0}　${mark('错')} ${R['错'] || 0}</span></div>
        <div class="split" style="margin:12px 0 4px"><i style="width:${(R['对'] || 0) / tot * 100}%;background:var(--sage)"></i><i style="width:${(R['半对'] || 0) / tot * 100}%;background:var(--amber)"></i><i style="width:${(R['错'] || 0) / tot * 100}%;background:var(--pen)"></i></div>
        <div class="bars" style="height:80px;margin-top:14px">${r.days.slice(-Math.min(days, 30)).map(d => `<div class="b ${d.day === today() ? 'today' : ''}" title="${d.day}：${d.n} 题"><i style="height:${Math.max(3, d.n / dmax * 60)}px"><em style="height:${d.n ? d.score / d.n * 100 : 0}%"></em></i>${days <= 7 ? d.day.slice(8) : ''}</div>`).join('')}</div></div>
      <div class="two" style="grid-template-columns:1fr 1fr;margin-top:14px">
        <div class="card pad"><h3 style="margin:0 0 10px;font:500 16px var(--serif)">错因</h3>${Object.keys(r.errors).length ? Object.entries(r.errors).map(([e, n]) => `<div class="hbar"><span>${esc(e)}</span><i><em style="width:${n / emax * 100}%"></em></i><span class="muted">${n}</span></div>`).join('') : '<div class="muted small">这段时间没有错题。</div>'}</div>
        <div class="card pad"><h3 style="margin:0 0 10px;font:500 16px var(--serif)">错得最多的知识点</h3>${r.wrong_kp.length ? r.wrong_kp.map(([k, n]) => `<div class="row small" style="padding:4px 0"><a href="#/bank?kp=${k}&hide_done=1">${esc(kpName(k))}</a><span class="spacer"></span><span class="pen">×${n}</span></div>`).join('') : '<div class="muted small">没有。</div>'}</div>
      </div>
      <h2 class="sec">最近的作答</h2>
      <div class="card pad" style="padding-top:4px;padding-bottom:4px">${lg.items.length ? lg.items.map(a => `<div class="log-item"><div class="when">${esc(a.time.slice(5, 10))}<br>${esc(a.time.slice(11, 16))}</div>${mark(a.result)}
        <div class="body">${a.qid ? `<a href="#/q/${encodeURIComponent(a.qid)}" style="text-decoration:none"><div class="s">${tex(a.stem)}</div></a>` : `<div class="s">${esc(a.stem)}</div>`}
          <div class="row" style="gap:6px;margin-top:4px">${a.kp_names.map(n => `<span class="chip">${esc(n)}</span>`).join('')}${a.error_type ? `<span class="pen small">${esc(a.error_type)}</span>` : ''}<span class="tag">${esc(a.via || '')}</span></div></div>
        <button class="icon-btn" data-act="log-del" data-v="${a.id}" title="删除这条记录">${ic('trash')}</button></div>`).join('') : '<div class="empty"><span class="hand">还没有记录</span>在题卡上点 ✓ 记录对错，或者把作业照片发给豆包批改。</div>'}</div>
    </div>`;
  },
};

// ---------- 我的题本 ----------
VIEWS.mine = {
  async render(_, p) {
    if (!S.meta) await loadMeta();
    const nb = await api('/api/mine');
    const subs = Object.keys(nb.subjects);
    const cur = p.subject || subs[0] || '物理';
    return `<div class="wrap">
      <div class="page-head"><div><div class="eyebrow">来自学习文件夹</div><h1 class="title">我的题本</h1></div>
        <div class="row"><a class="btn sm ghost" href="#/log">${ic('log')}学习记录</a><a class="btn sm ghost" href="#/settings">${ic('settings')}设置</a></div></div>
      <div class="seg" style="margin-bottom:16px;flex-wrap:wrap">${subs.map(s => `<button class="${s === cur ? 'on' : ''}" onclick="go('#/mine?subject=${encodeURIComponent(s)}')">${esc(s)} ${nb.subjects[s]}</button>`).join('')}</div>
      <div class="two"><div><div id="mine-list" class="qlist"><div class="skel" style="height:120px"></div></div></div>
        <div class="grid">${nb.docs.map((d, i) => `<details class="card aside-card" ${i === 0 ? 'open' : ''}><summary style="cursor:pointer;font:500 16px var(--serif);list-style:none">${esc(d.title)}</summary><div class="md small" style="margin-top:8px;max-height:520px;overflow:auto">${md(d.md)}</div></details>`).join('')}
          ${nb.packs.length ? `<div class="card aside-card"><h3>每周学习包</h3>${nb.packs.map(x => `<div class="small">${esc(x)}</div>`).join('')}</div>` : ''}
          <div class="card aside-card small muted">网站记录每 20 秒同步一次，写到<br><code style="word-break:break-all">${esc(S.meta.sync_file)}</code></div></div></div></div>`;
  },
  async after(_, p) {
    const nb = await api('/api/mine');
    const cur = p.subject || Object.keys(nb.subjects)[0] || '物理';
    const r = await api(`/api/questions?subject=${encodeURIComponent(cur)}&custom=1&size=50`);
    const box = $('#mine-list'); if (!box) return;
    box.innerHTML = r.items.length ? r.items.map(it => qcard(it)).join('') : '<div class="empty card">这一科还没有题。</div>';
    typeset(box);
  },
};

// ---------- 设置 ----------
VIEWS.settings = {
  async render() {
    const m = await loadMeta();
    const s = m.site;
    const theme = tikuTheme().mode;
    const sw = ['#D97757', '#C6613F', '#6F8A55', '#5E8CB8', '#8A6A9E', '#C9962E', '#1F1E1D'];
    return `<div class="wrap narrow">
      <div class="page-head"><div><div class="eyebrow">外观和配合豆包</div><h1 class="title">设置</h1></div></div>
      <div class="card pad grid"><h3 style="margin:0;font:500 18px var(--serif)">网站</h3>
        <div class="grid" style="grid-template-columns:1fr 1fr"><label class="f">网站名<input class="input" name="title" value="${esc(s.title)}"></label><label class="f">怎么称呼你<input class="input" name="student" value="${esc(s.student)}"></label></div>
        <label class="f">首页手写口号<input class="input hand" style="font-size:17px" name="motto" value="${esc(s.motto)}"></label>
        <div class="f"><span class="small muted">主题色</span><div class="row">${sw.map(c => `<button type="button" data-act="sw" data-v="${c}" style="width:30px;height:30px;border-radius:50%;border:2px solid ${c === s.accent ? 'var(--ink)' : 'transparent'};background:${c};box-shadow:0 0 0 2px var(--paper) inset"></button>`).join('')}<input class="input" name="accent" value="${esc(s.accent)}" style="width:110px;font-family:var(--mono)"></div></div>
        <label class="f">首页公告（支持 Markdown，留空不显示）<textarea class="textarea" name="announcement">${esc(s.announcement)}</textarea></label>
        <label class="f">自定义 CSS（高级）<textarea class="textarea" name="custom_css" style="font:13px/1.6 var(--mono);min-height:110px" placeholder=":root { --hand: 'Xingkai SC'; }">${esc(s.custom_css)}</textarea></label>
        <div class="row end"><span class="small muted">这里改的只存在这台设备上，点「交给豆包」才会写进题库。也可以直接跟豆包说：“把主题色换成蓝色”。</span><span class="spacer"></span><button class="btn primary" data-act="site-save">保存</button></div></div>
      <div class="card pad grid" style="margin-top:14px"><h3 style="margin:0;font:500 18px var(--serif)">这台设备</h3>
        <div class="row"><span>外观</span><span class="spacer"></span><div class="seg">${[['time', '跟随时间'], ['', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(([v, t]) => `<button class="${theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${t}</button>`).join('')}</div></div></div>
      <div class="card pad grid small" style="margin-top:14px"><h3 style="margin:0;font:500 18px var(--serif)">配合豆包</h3><div>这个平台是从你的题库文件夹生成的。做题、收藏、练习篮、在线答题都在这里；<b>加题、改题、批改照片、讲题、换样式</b>跟豆包说：</div><div class="muted">“这是今天的作业，整理进题库”+ 照片 · “帮我批改”+ 照片 · “把 WL-0012 讲清楚” · “平台换成深蓝色，名字叫小林的冲刺站” · “重新生成痕迹重构平台”</div><div>新作答先存在这台设备的浏览器里。做完点左下角「交给豆包」，复制那段文字发给豆包，它会记进题库并重新生成平台。</div><div class="row end"><button class="btn sm" data-act="henji-export">交给豆包</button><button class="btn sm ghost" data-act="demo-reset">清空这台设备上的数据</button></div></div>
    </div>`;
  },
};

// ---------- AI 面板 ----------
function aiShell() {
  const el = $('#ai');
  el.innerHTML = `<div class="ai-h"><span class="spark"></span><span class="t">豆包助手</span><span class="model" title="${esc(S.meta ? S.meta.ai.model : '')}">${S.meta && S.meta.ai.enabled ? 'doubao' : '复制给豆包'}</span><span class="sp"></span>
      <button class="icon-btn" data-act="ai-hist" title="历史对话">${ic('history')}</button><button class="icon-btn" data-act="ai-new" title="新对话">${ic('newchat')}</button><button class="icon-btn" data-act="ai-close" title="关闭">${ic('close')}</button></div>
    <div class="ai-body" id="ai-body"></div>
    <div class="ai-foot"><div class="composer"><div class="thumbs" id="ai-thumbs"></div>
      <textarea id="ai-in" rows="1" placeholder="让豆包挑题、讲题、批改作业……" enterkeyhint="send"></textarea>
      <div class="tools"><label class="icon-btn" title="上传图片或拍照">${ic('camera')}<input type="file" accept="image/*" multiple hidden id="ai-file"></label>
        <button class="think ${S.ai.thinking ? 'on' : ''}" data-act="ai-think" type="button">${ic('brain', '').replace('<svg', '<svg width="14" height="14"')}深度思考</button>
        <button class="send" data-act="ai-send" id="ai-send" title="发送（Enter）">${ic('send')}</button></div></div></div>`;
  const ta = $('#ai-in');
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(180, ta.scrollHeight) + 'px'; });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); aiSend(); } });
  ta.addEventListener('paste', e => { const fs = [...(e.clipboardData || {}).files || []].filter(f => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); fs.forEach(addImage); } });
  $('#ai-file').addEventListener('change', e => { [...e.target.files].forEach(addImage); e.target.value = ''; });
}
function aiHello() {
  return `<div class="ai-hello"><span class="spark lg"></span><h3>想练点什么？</h3><p>在这里写下想问的，点发送会<b>复制</b>一段话，回到豆包（题库所在的项目）粘贴发送就行。豆包会查你的题库和作答记录来回答；拍作业照片、加题、改样式也在豆包里说。</p>
    <div class="sugg">${['今天该复习什么？出 6 道题给我', '把我最近的错题讲一遍', '我的薄弱点有哪些？怎么补？', '把这个平台的主题色换成雾蓝色', '重新生成痕迹重构平台'].map(t => `<button data-act="ask" data-v="${esc(t.replace('📷 ', ''))}">${esc(t)}</button>`).join('')}</div></div>`;
}
async function aiOpen(focus = true) {
  if (!S.meta) await loadMeta();
  if (!$('#ai-in')) aiShell();
  S.ai.open = true;
  $('#ai').hidden = false;
  $('#app').classList.add('ai-open');
  if (!$('#ai-body').dataset.loaded) await aiLoad(S.ai.cid);
  if (focus && window.innerWidth > 860) $('#ai-in').focus();
}
function aiClose() { S.ai.open = false; $('#ai').hidden = true; $('#app').classList.remove('ai-open'); }
async function aiLoad(cid) {
  const body = $('#ai-body');
  body.dataset.loaded = '1';
  S.ai.cid = cid; store.set('tiku-ai-cid', cid);
  if (!cid) { body.innerHTML = aiHello(); return; }
  try {
    const r = await api('/api/chats/' + cid);
    if (!r.messages.length) { body.innerHTML = aiHello(); return; }
    let html = '', steps = [];
    const flush = () => { if (steps.length) { html += `<div class="steps">${steps.join('')}</div>`; steps = []; } };
    for (const m of r.messages) {
      if (m.role === 'step') { steps.push(stepHTML(m.label, m.ok ? 'ok' : 'fail', m.summary)); continue; }
      flush();
      if (m.role === 'user') html += `<div class="msg user">${m.images.length ? `<div class="imgs">${m.images.map(u => `<img src="${esc(u)}" data-zoom alt="">`).join('')}</div>` : ''}${m.text ? `<div class="bub">${esc(m.text)}</div>` : ''}</div>`;
      else html += `<div class="msg bot ${m.error ? 'err' : ''}"><span class="spark sm"></span><div class="md">${md(m.text)}${m.error ? `<p>（${esc(m.error)}）</p>` : ''}</div></div>`;
    }
    flush();
    body.innerHTML = html;
    typeset(body); hydrateQrefs(body);
    body.scrollTop = body.scrollHeight;
  } catch (e) { S.ai.cid = null; store.set('tiku-ai-cid', null); body.innerHTML = aiHello(); }
}
const stepHTML = (label, st, sum) => `<div class="step ${st}"><span class="dot"></span><span>${esc(label)}</span>${sum ? `<span class="sum">· ${esc(sum)}</span>` : ''}</div>`;
async function addImage(file) {
  if (S.ai.images.length >= 4) { toast('一次最多 4 张图'); return; }
  try {
    const url = await downscale(file, 1800);
    const thumbs = $('#ai-thumbs');
    const box = document.createElement('div');
    box.innerHTML = `<img src="${url}" alt=""><button type="button" aria-label="去掉">×</button>`;
    thumbs.appendChild(box);
    const entry = { name: null, el: box };
    S.ai.images.push(entry);
    box.querySelector('button').onclick = () => { S.ai.images = S.ai.images.filter(x => x !== entry); box.remove(); };
    const r = await api('/api/upload', { method: 'POST', body: { data: url } });
    entry.name = r.name;
  } catch (e) { fail(e); }
}
function downscale(file, max) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      res(c.toDataURL('image/jpeg', .86));
    };
    img.onerror = () => rej(new Error('图片读不出来'));
    img.src = URL.createObjectURL(file);
  });
}
function pageCtx() { const c = pageCtx0(); return `当前学科：${S.subject}${c ? '；' + c : ''}`; }
function pageCtx0() {
  const r = S.route;
  if (r === 'q' && S.arg) { const d = S.qcache.get(S.arg); return `题目详情页，题号 ${S.arg}${d ? '：' + d.stem.slice(0, 80) : ''}`; }
  if (r === 'bank') { const p = S.params; const f = Object.entries(p).filter(([k, v]) => v && BANK_KEYS.includes(k)).map(([k, v]) => `${k}=${v}`).join('，'); return `题库页${f ? '，筛选：' + f : ''}`; }
  return { today: '首页（今日题单）', map: '知识图谱页', basket: '练习篮页', log: '学习记录页', mine: '我的题本页', settings: '设置页' }[r] || '';
}
async function aiAsk(text) { await aiOpen(false); $('#ai-in').value = text; aiSend(); }
async function aiSend() {
  if (S.ai.streaming) return;
  const ta = $('#ai-in');
  const text = ta.value.trim();
  if (S.ai.images.some(x => !x.name)) { toast('图片还在上传，稍等一下'); return; }
  const imgs = S.ai.images.map(x => x.name);
  if (!text && !imgs.length) return;
  if (!S.meta.ai.enabled) { const bd = $('#ai-body'); if ($('.ai-hello', bd)) bd.innerHTML = ''; ta.value = ''; await window.__henjiAsk(text, pageCtx()); bd.insertAdjacentHTML('beforeend', `<div class="msg user"><div class="bub">${esc(text)}</div></div><div class="msg bot"><div class="md">已复制。回到豆包，进你的题库项目，粘贴发送就行。</div></div>`); bd.scrollTop = bd.scrollHeight; toast('已复制，去豆包粘贴发送'); return; }
  const body = $('#ai-body');
  if ($('.ai-hello', body)) body.innerHTML = '';
  try { if (!S.ai.cid) { const r = await api('/api/chats', { method: 'POST' }); S.ai.cid = r.id; store.set('tiku-ai-cid', r.id); } } catch (e) { fail(e); return; }
  const urls = S.ai.images.map(x => '/uploads/' + x.name);
  ta.value = ''; ta.style.height = 'auto';
  S.ai.images.forEach(x => x.el.remove()); S.ai.images = [];
  body.insertAdjacentHTML('beforeend', `<div class="msg user">${urls.length ? `<div class="imgs">${urls.map(u => `<img src="${esc(u)}" data-zoom alt="">`).join('')}</div>` : ''}${text ? `<div class="bub">${esc(text)}</div>` : ''}</div>`);
  let steps = null, think = null, bot = null, txt = '', thinkTxt = '', pending = false, needRefresh = false, raf = 0;
  const newBot = () => {
    bot = document.createElement('div');
    bot.className = 'msg bot';
    bot.innerHTML = '<span class="spark sm spin"></span><div class="md caret"><span class="shimmer">正在想…</span></div>';
    body.appendChild(bot);
    txt = '';
  };
  newBot();
  const scroll = () => { if (body.scrollHeight - body.scrollTop - body.clientHeight < 160) body.scrollTop = body.scrollHeight; };
  const paint = () => { pending = false; cancelAnimationFrame(raf); if (!bot) return; $('.md', bot).innerHTML = md(txt) || '<span class="shimmer">正在想…</span>'; scroll(); };
  // 一段回复写完：最后画一次，再排公式、换题卡；之前排队的重绘一并取消
  const finish = () => { if (!bot) return; paint(); $('.md', bot).classList.remove('caret'); $('.spark', bot).classList.remove('spin'); typeset(bot); hydrateQrefs(bot); };
  S.ai.streaming = true; $('#ai-send').disabled = true;
  scroll();
  try {
    const r = await fetch(`/api/chats/${S.ai.cid}/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, images: imgs, page: pageCtx(), thinking: S.ai.thinking }) });
    if (!r.ok) { let j = {}; try { j = await r.json(); } catch (e) { /* */ } throw new Error(j.error || '发送失败'); }
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        if (!chunk.startsWith('data:')) continue;
        let ev; try { ev = JSON.parse(chunk.slice(5)); } catch (e) { continue; }
        if (ev.type === 'delta') {
          if (!bot) newBot();
          txt += ev.text; if (!pending) { pending = true; raf = requestAnimationFrame(paint); }
        } else if (ev.type === 'think') {
          if (!think) { think = document.createElement('details'); think.className = 'thinking'; think.innerHTML = `<summary>${ic('brain', '').replace('<svg', '<svg width="14" height="14"')}<span class="shimmer">深度思考中</span></summary><div class="tx"></div>`; body.insertBefore(think, bot); }
          thinkTxt += ev.text; $('.tx', think).textContent = thinkTxt; scroll();
        } else if (ev.type === 'step') {
          if (bot && !txt) { bot.remove(); bot = null; }
          else if (bot && txt) { finish(); bot = null; }
          if (!steps || steps.nextSibling) { steps = document.createElement('div'); steps.className = 'steps'; body.appendChild(steps); }
          if (ev.state === 'run') steps.insertAdjacentHTML('beforeend', stepHTML(ev.label, 'run', ''));
          else { const last = [...steps.querySelectorAll('.step.run')].pop(); const h = stepHTML(ev.label, ev.state, ev.summary); if (last) last.outerHTML = h; else steps.insertAdjacentHTML('beforeend', h); }
          scroll();
        } else if (ev.type === 'refresh') needRefresh = true;
        else if (ev.type === 'site') { await loadMeta(); reloadCustomCss(); toast('网站外观已更新'); }
        else if (ev.type === 'navigate') { if (window.innerWidth <= 860) aiClose(); go(ev.route); }
        else if (ev.type === 'paper') toast(`卷子做好了：<a href="/papers/${encodeURIComponent(ev.file)}" target="_blank">打开 PDF</a>`, 6000);
        else if (ev.type === 'error') { if (!bot) newBot(); bot.classList.add('err'); txt += (txt ? '\n\n' : '') + '⚠︎ ' + ev.text; paint(); }
      }
    }
  } catch (e) {
    if (!bot) newBot();
    bot.classList.add('err'); txt += (txt ? '\n\n' : '') + '⚠︎ ' + (e.message || '连接中断'); paint();
  } finally {
    S.ai.streaming = false; $('#ai-send').disabled = false;
    if (think) $('summary span', think).textContent = '思考过程';
    if (bot) { if (!txt) { cancelAnimationFrame(raf); bot.remove(); } else finish(); }
    scroll();
    if (needRefresh) { await softMeta(); if (!['bank'].includes(S.route)) route(true); }
  }
}
async function aiHistory() {
  const el = $('#ai');
  const old = $('.ai-hist', el);
  if (old) { old.remove(); return; }
  const r = await api('/api/chats');
  const box = document.createElement('div');
  box.className = 'ai-hist';
  box.innerHTML = `<div class="small muted" style="padding:6px 10px">历史对话（所有设备共用）</div>${r.chats.map(c => `<div class="it"><span class="nm" data-act="ai-pick" data-v="${c.id}">${esc(c.title)}</span><span class="tm">${esc(c.updated.slice(5, 16).replace('T', ' '))}</span><button class="icon-btn" data-act="ai-del" data-v="${c.id}" title="删除">${ic('trash')}</button></div>`).join('') || '<div class="empty">还没有对话。</div>'}`;
  el.appendChild(box);
}

// ---------- 事件 ----------
async function softMeta() { try { await loadMeta(); } catch (e) { /* 忽略 */ } }
document.addEventListener('click', async e => {
  const z = e.target.closest('[data-zoom]');
  if (z && !e.target.closest('.modal')) { modal(`<img src="${esc(z.src)}" alt="">`, 'zoom'); return; }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act, v = a.dataset.v, card = a.closest('[data-q]');
  if (a.tagName === 'FORM') return;
  if (a.tagName === 'BUTTON' || a.tagName === 'A') e.preventDefault();
  try {
    if (act.startsWith('qz-')) return await quizAct(act, v, a);
    switch (act) {
      case 'q-ans': return toggleAns(card);
      case 'q-rec': return toggleRec(card);
      case 'q-star': return toggleStar(card, $('[data-act=q-star]', card));
      case 'q-bask': return toggleBasket(card, $('[data-act=q-bask]', card));
      case 'qref-bask': return toggleBasket(card, a);
      case 'q-ai': return aiAsk(`我在看这道题 [[Q:${card.dataset.q}]]，先别告诉我答案，给我一点思路提示。`);
      case 'q-edit': return editModal(await getQ(card.dataset.q, true));
      case 'rec-res': {
        const pop = a.closest('.rec-pop');
        $$('.rec-btns button', pop).forEach(b => b.classList.toggle('on', b === a));
        if (v === '对') return saveRec(card, '对');
        pop.dataset.res = v; $('.rec-more', pop).hidden = false; return;
      }
      case 'rec-err': { const pop = a.closest('.rec-pop'); $$('[data-act=rec-err]', pop).forEach(b => b.classList.toggle('on', b === a)); pop.dataset.err = v; return; }
      case 'rec-save': { const pop = a.closest('.rec-pop'); if (!pop.dataset.err) { toast('选一个错因'); return; } return saveRec(card, pop.dataset.res, pop.dataset.err, $('[data-rec-note]', pop).value); }
      case 'rec-cancel': $('.slot-rec', card).innerHTML = ''; return;
      case 'bank-f': return bankFilterPop(a, a.dataset.k);
      case 'bank-clear': return setBank({ [a.dataset.k]: '' });
      case 'bank-reset': setHash('#/bank', true); return route();
      case 'bank-sort': if (v === 'random') store.set('tiku-seed', Math.random().toString(36).slice(2, 8)); return setBank({ sort: v });
      case 'bank-more': return loadBank();
      case 'bank-addall': { const ids = S.bank.items.map(x => x.id); if (!ids.length) return; const r = await api('/api/basket', { method: 'POST', body: { op: 'add', ids } }); S.meta.basket = r.ids; renderNav(); toast(`已加入 ${ids.length} 题，练习篮共 ${r.ids.length} 题 <a href="#/basket">去组卷</a>`); $$('[data-act=q-bask]').forEach(b => { b.classList.add('on'); b.innerHTML = ic('check'); }); return; }
      case 'add-q': return addQModal();
      case 'rec-mode': store.set('tiku-mode', v); $$('#rec-mode button').forEach(b => b.classList.toggle('on', b === a)); return loadRec();
      case 'rec-more': recSeed = Math.random().toString(36).slice(2, 8); store.set('tiku-rec-seed', recSeed); return loadRec();
      case 'rec-all': { const ids = ($('#rec').dataset.ids || '').split(',').filter(Boolean); if (!ids.length) return; const r = await api('/api/basket', { method: 'POST', body: { op: 'add', ids } }); S.meta.basket = r.ids; renderNav(); toast(`已加入练习篮（共 ${r.ids.length} 题） <a href="#/basket">去组卷</a>`); return; }
      case 'home-ask': { const t = $('#home-ask').value.trim(); if (t) { $('#home-ask').value = ''; aiAsk(t); } else aiOpen(); return; }
      case 'ask': return aiAsk(v);
      case 'card': return cardModal(v);
      case 'subj': return setSubject(v);
      case 'guide-more': { const g = a.closest('.guide'); g.classList.toggle('open'); a.textContent = g.classList.contains('open') ? '收起' : '展开全文'; return; }
      case 'map-edit': return go('#/map' + (v === '1' ? '?edit=1' : ''));
      case 'kp-do': return kpDo(a.dataset.k, v);
      case 'map-kp': { if (S.params.edit === '1') { const k = kpInfo(v); return mapToggle([v], !k.learned); } if ($('#mstage') && a.closest('#mstage')) return mapGoKp(v); return kpPop(a, v); }
      case 'map-ch': { if (S.params.edit !== '1' && $('#mstage')) return mapFocus(v); const c = S.meta.tree.find(x => x.id === v); const all = c.kps.every(k => k.learned); return mapToggle([v], !all); }
      case 'map-ch-learn': { const c = S.meta.tree.find(x => x.id === v); return mapToggle([v], !c.kps.every(k => k.learned)); }
      case 'map-ch-bank': return go(`#/bank?kp=${v}&hide_done=1`);
      case 'map-ch-ai': { const c = S.meta.tree.find(x => x.id === v); return aiAsk(`帮我梳理${S.subject}「${c.name}」（${v}）这一章：知识结构、${S.subject === '物理' ? '必会模型' : '答题模板'}和常见坑，再结合我的掌握情况挑 5 道题给我练。`); }
      case 'map-book': return mapBook(v);
      case 'map-center': return mapUnfocus();
      case 'map-unfocus': return mapUnfocus();
      case 'map-zoom': return mapZoom(v);
      case 'map-view': store.set('tiku-map-view', v); return route();
      case 'bk-up': case 'bk-down': { const it = a.closest('.bk-item'); const sib = act === 'bk-up' ? it.previousElementSibling : it.nextElementSibling; if (!sib) return; act === 'bk-up' ? it.parentNode.insertBefore(it, sib) : it.parentNode.insertBefore(sib, it); return saveOrder(); }
      case 'bk-rm': { const it = a.closest('.bk-item'); await api('/api/basket', { method: 'POST', body: { op: 'remove', ids: [it.dataset.q] } }); return route(true); }
      case 'bk-clear': if (await window.__henjiConfirm('清空练习篮？')) { await api('/api/basket', { method: 'POST', body: { op: 'clear' } }); route(true); } return;
      case 'demo-reset': if (await window.__henjiConfirm('清空这台设备上的数据（没交给豆包的作答、收藏、练习篮、在线答题）？')) { window.__demoReset(); location.reload(); } return;
      case 'henji-export': return window.__henjiOpenExport();
      case 'pp-ans': { const on = !a.classList.contains('on'); a.classList.toggle('on', on); store.set('tiku-pp-ans', on); return; }
      case 'pp-make': {
        a.disabled = true; a.innerHTML = '<span class="spark sm spin" style="color:#fff"></span>正在排版…';
        const w = window.open('', '_blank');
        try {
          const r = await api('/api/paper', { method: 'POST', body: { title: $('#pp-title').value, with_answers: store.get('tiku-pp-ans', false) } });
          if (w) { w.document.open(); w.document.write(r.html); w.document.close(); } else if (r.html) window.__henjiShowPaper(r.html);
          toast(r.error ? esc(r.error) : (w ? '卷子做好了，已在新窗口打开' : '卷子做好了'));
          route(true);
        } catch (err) { if (w) w.close(); throw err; }
        return;
      }
      case 'pp-reuse': { const r = await api('/api/basket', { method: 'POST', body: { op: 'add', ids: v.split(',') } }); S.meta.basket = r.ids; toast('已放回练习篮'); return route(true); }
      case 'log-del': if (await window.__henjiConfirm('删除这条作答记录？')) { await api('/api/attempt/' + v, { method: 'DELETE' }); toast('已删除'); route(true); softMeta(); } return;
      case 'sw': $('[name=accent]').value = v; document.documentElement.style.setProperty('--accent', v); return;
      case 'site-save': {
        const g = n => $(`[name=${n}]`).value;
        await api('/api/site', { method: 'POST', body: { title: g('title'), student: g('student'), motto: g('motto'), accent: g('accent'), announcement: g('announcement'), custom_css: g('custom_css') } });
        await loadMeta(); reloadCustomCss(); henjiBadge(); toast('已保存到这台设备，点「交给豆包」写进题库'); return;
      }
      case 'theme': { store.set('tiku-theme', v); themeSync(); return route(true); }
      case 'theme-toggle': return themeToggle();
      case 'map-theme': return themeToggle();
      case 'cfg-model': { await api('/api/config', { method: 'POST', body: { model: $('#cfg-model').value } }); toast('模型已切换'); return loadMeta(); }
      case 'cfg-pin': if (await window.__henjiConfirm('换一个访问码？已登录的手机、平板要重新输入。')) { await api('/api/config', { method: 'POST', body: { new_pin: true } }); route(true); } return;
      case 'ai-open': return S.ai.open ? aiClose() : aiOpen();
      case 'ai-close': return aiClose();
      case 'ai-send': return aiSend();
      case 'ai-new': S.ai.cid = null; store.set('tiku-ai-cid', null); $('#ai-body').innerHTML = aiHello(); $('.ai-hist') && $('.ai-hist').remove(); return $('#ai-in').focus();
      case 'ai-hist': return aiHistory();
      case 'ai-pick': $('.ai-hist').remove(); return aiLoad(+v);
      case 'ai-del': if (await window.__henjiConfirm('删除这段对话？')) { await api('/api/chats/' + v, { method: 'DELETE' }); if (+v === S.ai.cid) { S.ai.cid = null; store.set('tiku-ai-cid', null); $('#ai-body').innerHTML = aiHello(); } $('.ai-hist').remove(); aiHistory(); } return;
      case 'ai-think': S.ai.thinking = !S.ai.thinking; store.set('tiku-think', S.ai.thinking); a.classList.toggle('on', S.ai.thinking); return;
    }
  } catch (err) { fail(err); }
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-act=bank-search]');
  if (!f) return;
  e.preventDefault();
  setBank({ q: $('#bank-q').value.trim() });
});
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); S.ai.open ? aiClose() : aiOpen(); return; }
  if (e.key === 'Escape') { if (popEl) return closePop(); if ($('.mstage.full')) return mapZoom('full'); if ($('#layer .modal-bg')) return closeModals(); if (S.ai.open && window.innerWidth <= 1360) return aiClose(); }
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { const q = $('#bank-q'); if (q) { e.preventDefault(); q.focus(); } else { e.preventDefault(); go('#/bank'); setTimeout(() => $('#bank-q') && $('#bank-q').focus(), 300); } }
});

// ---------- 外观：太阳 / 月亮，跟随时间 ----------
const PERIODS = [
  [0, 300, '夜深了', ['已经很晚了，快去睡吧，知识点不会跑。', '睡眠才是最好的复习，明天再战。']],
  [300, 480, '早上好', ['清晨的大脑最清醒，先拿下一个小知识点。', '一日之计在于晨，做几道题热热身。', '早起的你已经赢了一半，今天也从一道题开始。']],
  [480, 690, '上午好', ['上午效率最高，适合啃难一点的题。', '专注 25 分钟，比磨蹭两小时更有用。', '把最难的那道留给现在。']],
  [690, 810, '中午好', ['中午别太拼，做两道题就去休息。', '吃饱了、睡一会儿，下午脑子转得更快。']],
  [810, 1050, '下午好', ['下午犯困？站起来走两步再做题。', '把上午的错题再过一遍，记得更牢。', '稳住节奏，一题一题来。']],
  [1050, 1170, '傍晚好', ['傍晚适合复盘：今天学会了什么？', '放学了，先把今天该复习的清掉。']],
  [1170, 1320, '晚上好', ['晚上是刷题的黄金时间，稳住节奏。', '每做对一道题，离目标就近一步。', '不求多，只求今天的题都弄懂。']],
  [1320, 1440, '夜深了', ['不早了，再做一道就睡，睡眠也是学习的一部分。', '熬夜伤记忆，今天到这里就很好。']],
];
function cheer(stats) {
  const d = new Date(), mins = d.getHours() * 60 + d.getMinutes();
  const p = PERIODS.find(x => mins >= x[0] && mins < x[1]) || PERIODS[0];
  const seed = d.getDate() + d.getHours();
  let text = p[3][seed % p[3].length];
  if (stats && mins >= 300 && mins < 1320) {
    if (stats.due) text += `今天还有 ${stats.due} 个知识点等你复习。`;
    else if (stats.bad) text += `先把「不会」的 ${stats.bad} 个补上。`;
  }
  return { day: mins >= 390 && mins < 1110, hello: p[2], text, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, mins };
}
function themeSync() {
  const t = tikuTheme();
  const tip = { time: '跟随时间', '': '跟随系统', light: '浅色', dark: '深色' }[t.mode];
  $$('.theme-btn, .m-theme').forEach(b => { b.innerHTML = ic(t.eff === 'dark' ? 'moon' : 'sun'); b.title = `现在是${t.eff === 'dark' ? '深色' : '浅色'}（${tip}），点一下切换`; });
  return t;
}
function themeToggle() {
  const t = tikuTheme(), next = t.eff === 'dark' ? 'light' : 'dark';
  const timeEff = cheer().day ? 'light' : 'dark';
  const mode = next === timeEff ? 'time' : next;  // 切回和时间一致的那一边，就恢复“跟随时间”
  store.set('tiku-theme', mode);
  themeSync();
  toast(mode === 'time' ? `${next === 'dark' ? '月亮出来了' : '太阳出来了'}，恢复跟随时间（6:30 亮，18:30 暗）` : `已切到${next === 'dark' ? '深色' : '浅色'}，在设置里可以改回“跟随时间”`);
  if (S.route === 'settings') route(true);
  mapClock();
}
setInterval(() => { const before = document.documentElement.dataset.eff; const t = themeSync(); if (t.eff !== before) mapClock(); mapClock(); }, 30000);
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeSync); } catch (e) { /* 老浏览器 */ }
themeSync();

// ---------- 多设备同步：每 4 秒看一次数据版本 ----------
async function poll() {
  if (document.visibilityState === 'visible') {
    try {
      const r = await api('/api/rev');
      if (S.siteRev && r.site !== S.siteRev) { await loadMeta(); reloadCustomCss(); }
      S.siteRev = r.site;
      if (S.rev && r.rev !== S.rev) {
        S.rev = r.rev;
        const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
        const busy = popEl || $('#layer .modal-bg') || $('.rec-pop') || $('.slot-ans .ans') || S.ai.streaming;
        await softMeta();
        if (!typing && !busy && !['bank', 'q', 'settings', 'quiz'].includes(S.route)) route(true);
      } else if (!S.rev) S.rev = r.rev;
    } catch (e) { /* 断网时静默重试 */ }
  }
  setTimeout(poll, 4000);
}

// ---------- 启动 ----------
(async function boot() {
  try { await loadMeta(); } catch (e) { $('#main').innerHTML = `<div class="wrap"><div class="empty"><span class="hand">连不上服务器</span>${esc(e.message)}</div></div>`; return; }
  aiShell();
  await route();
  retypesetWhenLoaded();
  setTimeout(poll, 4000);
  if (store.get('tiku-ai-open', false) && window.innerWidth > 1360) aiOpen(false);
})();
