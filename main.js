'use strict';

// localStorage はほかのアプリと共有される（同じ t-of.github.io のため）。
// キーは必ず 'paper-feed.' で始める。
const STORE = 'paper-feed.';

function load(key, fallback) {
  try {
    const v = localStorage.getItem(STORE + key);
    return v == null ? fallback : JSON.parse(v);
  } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(STORE + key, JSON.stringify(value)); } catch { /* 保存できなくても遊べる */ }
}

WebAppKit.init({ title: 'PAPER FEED', text: '分野のアカウントが毎朝、新しい論文を要約して投稿する。すき間時間で高度な雑学を。' });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js');
}

// 音を使うときは、鳴らす前と音の設定を切り替えたときにこれを呼ぶ（RULES.md §5「音」）。
function setAudioSession(soundOn) {
  try { if (navigator.audioSession) navigator.audioSession.type = soundOn ? 'playback' : 'auto'; } catch { /* 対応していない */ }
}

// ---- ここからアプリ本体 ----
// 分野がアカウントになって論文を「投稿」する SNS 風のタイムライン。
// SNS の定番の作り（下のタブ、ストーリー、二回押しでいいね、プロフィール）を使い、見た目は T.OF... のもの。
// データは data/accounts.json と data/posts.json（tools/fetch.py が作る）。外から来た文字は textContent で入れる。

const state = {
  accounts: [],
  byHandle: new Map(),
  posts: [],
  view: load('view', 'home'),
  feed: load('feed', 'all'),
  query: '',
  follows: new Set(load('follows', [])),
  saved: load('saved', {}),          // id → 投稿（データが入れ替わっても残す）
  liked: new Set(load('liked', [])),
  seen: new Set(load('seen', [])),   // ストーリーで見た投稿の id
  sound: load('sound', true),
};
const VIEWS = ['home', 'search', 'saved', 'me'];
if (!VIEWS.includes(state.view)) state.view = 'home';

const $ = (sel) => document.querySelector(sel);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  heart: 'M12 20s-7-4.4-8.6-9A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.6 4C19 15.6 12 20 12 20z',
  save: 'M6 3.5h12v17l-6-4.5-6 4.5z',
  share: 'M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5v7h14v-7',
  link: 'M14 4h6v6M20 4l-9 9M18 13.5V20H4V6h6.5',
};
function icon(name) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}

// ---- 音（Web Audio で短く鳴らす） ----
let actx = null;
function beep(kind) {
  if (!state.sound) return;
  try {
    setAudioSession(true);
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime;
    const notes = { tap: [660], on: [660, 990], off: [520, 390], save: [784, 1175], like: [880, 1320] }[kind] || [660];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t0 = t + i * 0.06;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.1, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
      o.connect(g).connect(actx.destination);
      o.start(t0); o.stop(t0 + 0.13);
    });
  } catch { /* 音が出せなくても使える */ }
}

let toastTimer = 0;
function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 1600);
}

// ---- 表示の部品 ----
function avatar(acc, size) {
  const a = el('span', 'avatar' + (size ? ' avatar--' + size : ''), acc ? acc.mark : '?');
  a.style.background = acc ? acc.color : '#555';
  a.setAttribute('aria-hidden', 'true');
  return a;
}
function ago(date) {
  const d = Math.floor((Date.now() - new Date(date + 'T00:00:00').getTime()) / 86400000);
  if (d <= 0) return '今日';
  if (d === 1) return '昨日';
  if (d < 30) return `${d}日前`;
  return date;
}
function licenseLabel(url) {
  if (!url) return '';
  if (url.includes('/by-sa/')) return 'CC BY-SA';
  if (url.includes('/by/')) return 'CC BY';
  if (url.includes('/zero/')) return 'CC0';
  return '';
}
const postsOf = (h) => state.posts.filter((p) => p.account === h);

function toggleFollow(handle) {
  const on = !state.follows.has(handle);
  if (on) state.follows.add(handle); else state.follows.delete(handle);
  save('follows', [...state.follows]);
  beep(on ? 'on' : 'off');
  return on;
}
function followBtn(acc) {
  const b = el('button', 'follow');
  const paint = () => {
    const on = state.follows.has(acc.handle);
    b.textContent = on ? 'フォロー中' : 'フォロー';
    b.classList.toggle('follow--on', on);
    b.setAttribute('aria-pressed', String(on));
  };
  paint();
  b.addEventListener('click', (e) => { e.stopPropagation(); toggleFollow(acc.handle); paint(); renderStories(); });
  return b;
}

function setLiked(p, on) {
  if (on) state.liked.add(p.id); else state.liked.delete(p.id);
  save('liked', [...state.liked]);
}
function setSaved(p, on) {
  if (on) state.saved[p.id] = p; else delete state.saved[p.id];
  save('saved', state.saved);
}

function actBtn(name, label, onClick) {
  const b = el('button', 'act act--' + name);
  b.setAttribute('aria-label', label);
  b.append(icon(name));
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(b); });
  return b;
}

function heartPop(host) {
  const h = el('span', 'pop');
  h.append(icon('heart'));
  host.append(h);
  setTimeout(() => h.remove(), 700);
}

function postCard(p) {
  const acc = state.byHandle.get(p.account);
  const card = el('article', 'post');

  const side = el('button', 'post__side');
  side.setAttribute('aria-label', `${acc ? acc.name : p.account} のページ`);
  side.append(avatar(acc));
  side.addEventListener('click', () => openProfile(p.account));

  const main = el('div', 'post__main');
  const head = el('div', 'post__head');
  const name = el('button', 'post__name', acc ? acc.name : p.account);
  name.addEventListener('click', () => openProfile(p.account));
  head.append(name, el('span', 'post__handle', `@${p.account} ・ ${ago(p.date)}`));
  main.append(head);

  const body = el('div', 'post__body');
  if (p.q) {
    body.append(el('p', 'post__q', p.q), el('p', 'post__text', p.summary));
  } else {
    const raw = p.abstract.length > 220 ? p.abstract.slice(0, 220) + '…' : p.abstract;
    body.append(el('p', 'post__q', p.title), el('p', 'post__text post__text--en', raw), el('p', 'post__note', '要約前（英語の概要）'));
  }
  if (p.image) {
    const fig = el('figure', 'post__fig');
    const img = el('img');
    img.src = p.image; img.alt = `「${p.title}」の図1`;
    img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
    img.addEventListener('error', () => fig.remove());
    fig.append(img, el('figcaption', null, `図: arXiv より（${licenseLabel(p.license)}）`));
    body.append(fig);
  }
  main.append(body);

  const meta = el('details', 'post__meta');
  meta.append(el('summary', null, '論文の情報'));
  meta.append(el('p', 'post__title', p.title));
  meta.append(el('p', 'post__authors', p.authors.join(', ') + (p.authors.length >= 4 ? ' ほか' : '')));
  main.append(meta);

  // 行動の列: いいね・保存・共有・論文へ
  const acts = el('div', 'post__acts');
  const like = actBtn('heart', 'おもしろい', () => {
    const on = !state.liked.has(p.id);
    setLiked(p, on); paintLike();
    if (on) { beep('like'); heartPop(body); }
  });
  const paintLike = () => {
    const on = state.liked.has(p.id);
    like.classList.toggle('is-on', on); like.setAttribute('aria-pressed', String(on));
  };
  const keep = actBtn('save', 'あとで読む', () => {
    const on = !state.saved[p.id];
    setSaved(p, on); paintKeep(); beep(on ? 'save' : 'off');
    toast(on ? 'あとで読むに入れた' : '保存から外した');
    if (state.view === 'saved') render();
  });
  const paintKeep = () => {
    const on = !!state.saved[p.id];
    keep.classList.toggle('is-on', on); keep.setAttribute('aria-pressed', String(on));
  };
  const share = actBtn('share', '共有', () => {
    beep('tap');
    WebAppKit.share({ title: p.q || p.title, text: `${p.q || p.title}\n${p.title}`, url: p.url });
  });
  const go = el('a', 'act act--go');
  go.href = p.url; go.target = '_blank'; go.rel = 'noopener';
  go.append(el('span', null, '論文'), icon('link'));
  go.addEventListener('click', () => beep('tap'));
  paintLike(); paintKeep();
  acts.append(like, keep, share, go);
  main.append(acts);

  // 本文を二回すばやく押すと、おもしろい
  let last = 0;
  body.addEventListener('click', () => {
    const now = Date.now();
    if (now - last < 320) {
      if (!state.liked.has(p.id)) { setLiked(p, true); paintLike(); beep('like'); }
      heartPop(body);
      last = 0;
    } else last = now;
  });

  card.append(side, main);
  return card;
}

function accountRow(acc) {
  const row = el('div', 'acct');
  const who = el('button', 'acct__who');
  who.append(avatar(acc));
  const names = el('span', 'acct__names');
  names.append(el('b', null, acc.name), el('span', 'post__handle', '@' + acc.handle), el('span', 'acct__bio', acc.bio));
  who.append(names);
  who.addEventListener('click', () => openProfile(acc.handle));
  row.append(who, followBtn(acc));
  return row;
}

const endMark = (text) => el('p', 'end', text);
const hint = (text) => el('p', 'hint', text);

// ---- ストーリー（分野ごとの今日の論文を 1 枚ずつ） ----
function storyAccounts() {
  const order = [...state.accounts].sort((a, b) =>
    (state.follows.has(b.handle) - state.follows.has(a.handle)));
  return order.filter((a) => postsOf(a.handle).length);
}
function unseen(h) { return postsOf(h).some((p) => !state.seen.has(p.id)); }

function renderStories() {
  const box = $('#stories');
  box.replaceChildren();
  box.hidden = state.view !== 'home';
  if (box.hidden) return;
  const accs = storyAccounts().sort((a, b) => unseen(b.handle) - unseen(a.handle));
  accs.forEach((a) => {
    const b = el('button', 'story-chip' + (unseen(a.handle) ? ' is-new' : ''));
    b.setAttribute('aria-label', `${a.name} の今日の論文`);
    const ring = el('span', 'story-chip__ring');
    ring.append(avatar(a, 'story'));
    b.append(ring, el('span', 'story-chip__name', a.name));
    b.addEventListener('click', () => openStory(a.handle));
    box.append(b);
  });
}

const story = { list: [], acc: 0, i: 0 };
function openStory(handle) {
  story.list = storyAccounts().map((a) => a.handle);
  story.acc = Math.max(0, story.list.indexOf(handle));
  const ps = postsOf(handle);
  story.i = Math.max(0, ps.findIndex((p) => !state.seen.has(p.id)));
  $('#story').hidden = false;
  document.body.classList.add('lock');
  beep('tap');
  showStory();
}
function closeStory() {
  $('#story').hidden = true;
  document.body.classList.remove('lock');
  renderStories();
}
function showStory() {
  const h = story.list[story.acc];
  const acc = state.byHandle.get(h);
  const ps = postsOf(h);
  const p = ps[story.i];
  state.seen.add(p.id); save('seen', [...state.seen]);

  const bars = $('#storyBars'); bars.replaceChildren();
  ps.forEach((_, k) => bars.append(el('span', 'bar' + (k < story.i ? ' bar--done' : k === story.i ? ' bar--now' : ''))));

  const who = $('#storyWho'); who.replaceChildren();
  const w = el('button', 'story__who');
  w.append(avatar(acc, 'sm'), el('b', null, acc.name), el('span', 'post__handle', ago(p.date)));
  w.addEventListener('click', () => { closeStory(); openProfile(h); });
  who.append(w);

  const body = $('#storyBody'); body.replaceChildren();
  body.style.setProperty('--c', acc.color);
  body.append(el('p', 'story__q', p.q || p.title));
  if (p.image) {
    const img = el('img', 'story__img'); img.src = p.image; img.alt = `「${p.title}」の図1`;
    img.referrerPolicy = 'no-referrer'; img.addEventListener('error', () => img.remove());
    body.append(img);
  }
  body.append(el('p', 'story__text', p.summary || p.abstract.slice(0, 260) + '…'));
  const row = el('div', 'story__acts');
  const keep = el('button', 'pill', state.saved[p.id] ? '保存ずみ' : 'あとで読む');
  keep.addEventListener('click', (e) => {
    e.stopPropagation();
    const on = !state.saved[p.id]; setSaved(p, on);
    keep.textContent = on ? '保存ずみ' : 'あとで読む'; beep(on ? 'save' : 'off');
  });
  const go = el('a', 'pill pill--solid', '論文を読む ↗');
  go.href = p.url; go.target = '_blank'; go.rel = 'noopener';
  row.append(keep, go);
  body.append(row);
}
function stepStory(d) {
  const ps = postsOf(story.list[story.acc]);
  story.i += d;
  if (story.i >= ps.length) {
    story.acc += 1; story.i = 0;
    if (story.acc >= story.list.length) { closeStory(); toast('今日のストーリーはここまで'); return; }
  } else if (story.i < 0) {
    if (story.acc === 0) { story.i = 0; return; }
    story.acc -= 1; story.i = postsOf(story.list[story.acc]).length - 1;
  }
  beep('tap');
  showStory();
}
$('#storyNext').addEventListener('click', () => stepStory(1));
$('#storyPrev').addEventListener('click', () => stepStory(-1));
$('#storyClose').addEventListener('click', closeStory);
document.addEventListener('keydown', (e) => {
  if ($('#story').hidden) return;
  if (e.key === 'ArrowRight') stepStory(1);
  else if (e.key === 'ArrowLeft') stepStory(-1);
  else if (e.key === 'Escape') closeStory();
});

// ---- 画面 ----
function renderHome(v) {
  let list = state.posts;
  if (state.feed === 'following') {
    if (!state.follows.size) {
      v.append(hint('まだ何もフォローしていない。気になる分野をフォローすると、ここに流れる。'));
      state.accounts.forEach((a) => v.append(accountRow(a)));
      return;
    }
    list = list.filter((p) => state.follows.has(p.account));
  } else if (!state.follows.size) {
    v.append(hint('「さがす」で分野をフォローすると、「フォロー中」に自分の分野だけが流れる。'));
  }
  list.forEach((p) => v.append(postCard(p)));
  v.append(endMark(list.length ? '今日の投稿はここまで。また明日。' : 'まだ投稿がない。'));
}

function renderSearch(v) {
  const box = el('div', 'search');
  const input = el('input', 'search__input');
  input.type = 'search'; input.placeholder = '論文や分野をさがす'; input.value = state.query;
  input.setAttribute('aria-label', '論文や分野をさがす');
  box.append(input);
  v.append(box);
  const out = el('div');
  v.append(out);
  const paint = () => {
    out.replaceChildren();
    const q = state.query.trim().toLowerCase();
    if (!q) {
      out.append(el('h2', 'sec', '分野'));
      const grid = el('div', 'grid');
      state.accounts.forEach((a) => {
        const t = el('button', 'tile');
        t.style.setProperty('--c', a.color);
        t.append(el('span', 'tile__mark', a.mark), el('b', null, a.name), el('span', 'tile__n', `今日 ${postsOf(a.handle).length} 件`));
        if (state.follows.has(a.handle)) t.append(el('span', 'tile__on', 'フォロー中'));
        t.addEventListener('click', () => openProfile(a.handle));
        grid.append(t);
      });
      out.append(grid);
      return;
    }
    const accs = state.accounts.filter((a) => (a.name + a.handle + a.bio).toLowerCase().includes(q));
    accs.forEach((a) => out.append(accountRow(a)));
    const hits = state.posts.filter((p) => [p.q, p.summary, p.title, p.abstract].join(' ').toLowerCase().includes(q));
    hits.forEach((p) => out.append(postCard(p)));
    if (!accs.length && !hits.length) out.append(hint('見つからなかった。'));
  };
  input.addEventListener('input', () => { state.query = input.value; paint(); });
  paint();
}

function renderSaved(v) {
  v.append(el('h2', 'sec', 'あとで読む'));
  const list = Object.values(state.saved).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!list.length) { v.append(hint('しおりを押した投稿がここにたまる。')); return; }
  list.forEach((p) => v.append(postCard(p)));
}

function renderMe(v) {
  const head = el('div', 'me');
  head.append(el('div', 'me__cover'));
  const me = el('span', 'avatar avatar--big me__avatar', '自');
  head.append(me, el('h2', 'me__name', 'あなた'), el('p', 'me__sub', 'フォロー・いいね・保存はこの端末にだけ残る。'));
  const stats = el('div', 'stats');
  [[state.follows.size, 'フォロー中の分野'], [state.liked.size, 'おもしろい'], [Object.keys(state.saved).length, 'あとで読む']]
    .forEach(([n, l]) => { const s = el('div', 'stat'); s.append(el('b', null, String(n)), el('span', null, l)); stats.append(s); });
  head.append(stats);
  v.append(head);

  const set = el('div', 'settings');
  const snd = el('button', 'pill', state.sound ? '効果音: あり' : '効果音: なし');
  snd.setAttribute('aria-pressed', String(state.sound));
  snd.addEventListener('click', () => {
    state.sound = !state.sound; save('sound', state.sound); setAudioSession(state.sound);
    snd.textContent = state.sound ? '効果音: あり' : '効果音: なし'; snd.setAttribute('aria-pressed', String(state.sound));
    beep('tap');
  });
  set.append(snd);
  v.append(set);

  v.append(el('h2', 'sec', 'フォロー中'));
  const fol = state.accounts.filter((a) => state.follows.has(a.handle));
  if (!fol.length) v.append(hint('まだ何もフォローしていない。'));
  fol.forEach((a) => v.append(accountRow(a)));
}

function render() {
  document.querySelectorAll('.dock__btn').forEach((b) => {
    const on = b.dataset.view === state.view;
    b.classList.toggle('is-on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#seg').hidden = state.view !== 'home';
  document.querySelectorAll('.seg__btn').forEach((b) => {
    const on = b.dataset.feed === state.feed;
    b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on));
  });
  renderStories();
  const v = $('#view');
  v.replaceChildren();
  ({ home: renderHome, search: renderSearch, saved: renderSaved, me: renderMe })[state.view](v);
}

function go(view) {
  if (view === state.view) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  state.view = view; save('view', view); beep('tap'); render(); window.scrollTo(0, 0);
}
document.querySelectorAll('.dock__btn').forEach((b) => b.addEventListener('click', () => go(b.dataset.view)));
document.querySelectorAll('.seg__btn').forEach((b) => b.addEventListener('click', () => {
  state.feed = b.dataset.feed; save('feed', state.feed); beep('tap'); render(); window.scrollTo(0, 0);
}));

// 下に読み進めると上の帯を隠し、少し戻すと出す
let lastY = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  $('#top').classList.toggle('is-hidden', y > lastY && y > 120);
  lastY = y;
}, { passive: true });

// ---- プロフィール ----
function openProfile(handle) {
  const acc = state.byHandle.get(handle);
  if (!acc) return;
  beep('tap');
  $('#profileTitle').textContent = acc.name;
  const body = $('#profileBody');
  body.replaceChildren();
  const cover = el('div', 'prof__cover'); cover.style.background = acc.color;
  const row = el('div', 'prof__row');
  row.append(avatar(acc, 'big'), followBtn(acc));
  const ps = postsOf(handle);
  const stats = el('p', 'prof__stats');
  stats.append(el('b', null, String(ps.length)), document.createTextNode(' 件の新着'));
  body.append(cover, row, el('h2', 'prof__name', acc.name), el('span', 'post__handle', '@' + acc.handle),
    el('p', 'prof__bio', acc.bio), stats);
  const src = el('p', 'prof__src', acc.source === 'arxiv' ? `arXiv の ${acc.query} の新着から` : 'OpenAlex の JAIST の新着から');
  body.append(src);
  ps.forEach((p) => body.append(postCard(p)));
  if (!ps.length) body.append(endMark('まだ投稿がない。'));
  $('#profile').hidden = false;
  $('#profile').scrollTop = 0;
  document.body.classList.add('lock');
  history.pushState({ profile: handle }, '');
}
function closeProfile() { $('#profile').hidden = true; document.body.classList.remove('lock'); render(); }
$('#profileClose').addEventListener('click', () => history.back());
window.addEventListener('popstate', () => { if (!$('#profile').hidden) closeProfile(); });

async function start() {
  $('#view').append(hint('読み込み中…'));
  try {
    const [accs, data] = await Promise.all([
      fetch('./data/accounts.json').then((r) => r.json()),
      fetch('./data/posts.json').then((r) => r.json()),
    ]);
    state.accounts = accs;
    state.byHandle = new Map(accs.map((a) => [a.handle, a]));
    state.posts = (data.posts || []).filter((p) => state.byHandle.has(p.account));
    if (data.updated) $('#updated').textContent = `更新 ${data.updated.slice(5, 10).replace('-', '/')} ・ `;
  } catch {
    $('#view').replaceChildren(hint('投稿を読み込めなかった。つながっているか確かめて、もう一度開いてみて。'));
    return;
  }
  render();
}
start();
