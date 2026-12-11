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
// 分野がアカウントになって論文を「投稿」するタイムライン。
// データは data/accounts.json と data/posts.json（tools/fetch.py が毎朝作る）。外から来た文字は textContent で入れる。

const state = {
  accounts: [],
  byHandle: new Map(),
  posts: [],
  tab: load('tab', 'following'),
  follows: new Set(load('follows', [])),
  saved: load('saved', {}),          // id → 投稿（あとで読む。データが入れ替わっても残す）
  liked: new Set(load('liked', [])),
  sound: load('sound', true),
};

const $ = (sel) => document.querySelector(sel);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// ---- 音（Web Audio で短く鳴らす） ----
let ctx = null;
function beep(kind) {
  if (!state.sound) return;
  try {
    setAudioSession(true);
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    const notes = { tap: [660], on: [660, 990], off: [520, 390], save: [784, 1175] }[kind] || [660];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.07 + 0.12);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.14);
    });
  } catch { /* 音が出せなくても使える */ }
}
function renderSoundBtn() {
  const b = $('#soundBtn');
  b.textContent = state.sound ? '音あり' : '音なし';
  b.setAttribute('aria-pressed', String(state.sound));
}
$('#soundBtn').addEventListener('click', () => {
  state.sound = !state.sound; save('sound', state.sound);
  setAudioSession(state.sound); renderSoundBtn(); beep('tap');
});

// ---- 表示の部品 ----
function avatar(acc, big) {
  const a = el('span', 'avatar' + (big ? ' avatar--big' : ''), acc ? acc.mark : '?');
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

function followBtn(acc) {
  const b = el('button', 'follow');
  const paint = () => {
    const on = state.follows.has(acc.handle);
    b.textContent = on ? 'フォロー中' : 'フォロー';
    b.classList.toggle('follow--on', on);
    b.setAttribute('aria-pressed', String(on));
  };
  paint();
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.follows.has(acc.handle)) { state.follows.delete(acc.handle); beep('off'); }
    else { state.follows.add(acc.handle); beep('on'); }
    save('follows', [...state.follows]);
    paint();
  });
  return b;
}

function postCard(p) {
  const acc = state.byHandle.get(p.account);
  const card = el('article', 'post');

  const head = el('header', 'post__head');
  const who = el('button', 'post__who');
  who.append(avatar(acc));
  const names = el('span', 'post__names');
  names.append(el('b', null, acc ? acc.name : p.account), el('span', 'post__handle', `@${p.account} ・ ${ago(p.date)}`));
  who.append(names);
  who.addEventListener('click', () => openProfile(p.account));
  head.append(who);
  card.append(head);

  if (p.q) {
    card.append(el('p', 'post__q', p.q));
    card.append(el('p', 'post__text', p.summary));
  } else {
    card.append(el('p', 'post__q', p.title));
    const raw = p.abstract.length > 220 ? p.abstract.slice(0, 220) + '…' : p.abstract;
    const t = el('p', 'post__text post__text--en', raw);
    card.append(t, el('p', 'post__note', '要約前（英語の概要）'));
  }

  if (p.image) {
    const fig = el('figure', 'post__fig');
    const img = el('img');
    img.src = p.image; img.alt = `「${p.title}」の図1`;
    img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.decoding = 'async';
    img.addEventListener('error', () => fig.remove());
    fig.append(img, el('figcaption', null, `図: arXiv より（${licenseLabel(p.license)}）`));
    card.append(fig);
  }

  const meta = el('details', 'post__meta');
  meta.append(el('summary', null, '論文の情報'));
  meta.append(el('p', 'post__title', p.title));
  meta.append(el('p', 'post__authors', p.authors.join(', ') + (p.authors.length >= 4 ? ' ほか' : '')));
  card.append(meta);

  const acts = el('footer', 'post__acts');
  const like = el('button', 'act');
  const paintLike = () => {
    const on = state.liked.has(p.id);
    like.textContent = on ? '♥ おもしろい' : '♡ おもしろい';
    like.classList.toggle('act--on', on);
    like.setAttribute('aria-pressed', String(on));
  };
  paintLike();
  like.addEventListener('click', () => {
    if (state.liked.has(p.id)) state.liked.delete(p.id); else { state.liked.add(p.id); beep('on'); }
    save('liked', [...state.liked]); paintLike();
  });

  const keep = el('button', 'act');
  const paintKeep = () => {
    const on = !!state.saved[p.id];
    keep.textContent = on ? '★ あとで読む' : '☆ あとで読む';
    keep.classList.toggle('act--on', on);
    keep.setAttribute('aria-pressed', String(on));
  };
  paintKeep();
  keep.addEventListener('click', () => {
    if (state.saved[p.id]) { delete state.saved[p.id]; beep('off'); }
    else { state.saved[p.id] = p; beep('save'); }
    save('saved', state.saved); paintKeep();
    if (state.tab === 'saved') render();
  });

  const go = el('a', 'act act--go', '論文を読む ↗');
  go.href = p.url; go.target = '_blank'; go.rel = 'noopener';
  go.addEventListener('click', () => beep('tap'));

  acts.append(like, keep, go);
  card.append(acts);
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

function endMark(text) { return el('p', 'end', text); }

function render() {
  document.querySelectorAll('.tab').forEach((t) => {
    const on = t.dataset.tab === state.tab;
    t.classList.toggle('tab--on', on);
    t.setAttribute('aria-selected', String(on));
  });
  const feed = $('#feed');
  feed.replaceChildren();

  if (state.tab === 'accounts') {
    feed.append(el('p', 'hint', 'フォローした分野の投稿が「フォロー中」に流れる。知らない分野ものぞいてみて。'));
    state.accounts.forEach((a) => feed.append(accountRow(a)));
    return;
  }
  if (state.tab === 'saved') {
    const list = Object.values(state.saved).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!list.length) { feed.append(el('p', 'hint', '☆ を押した投稿がここにたまる。')); return; }
    list.forEach((p) => feed.append(postCard(p)));
    return;
  }

  let list = state.posts;
  if (state.tab === 'following') {
    if (!state.follows.size) {
      feed.append(el('p', 'hint', 'まだ何もフォローしていない。気になる分野をフォローしよう。'));
      state.accounts.forEach((a) => feed.append(accountRow(a)));
      return;
    }
    list = list.filter((p) => state.follows.has(p.account));
  }
  list.forEach((p) => feed.append(postCard(p)));
  feed.append(endMark(list.length ? '今日の投稿はここまで。また明日。' : 'まだ投稿がない。'));
}

function openProfile(handle) {
  const acc = state.byHandle.get(handle);
  if (!acc) return;
  beep('tap');
  const body = $('#profileBody');
  body.replaceChildren();
  const top = el('div', 'prof');
  top.append(avatar(acc, true));
  const names = el('div', 'prof__names');
  names.append(el('h2', null, acc.name), el('span', 'post__handle', '@' + acc.handle));
  top.append(names, followBtn(acc));
  body.append(top, el('p', 'prof__bio', acc.bio));
  const posts = state.posts.filter((p) => p.account === handle);
  posts.forEach((p) => body.append(postCard(p)));
  if (!posts.length) body.append(endMark('まだ投稿がない。'));
  $('#profile').hidden = false;
  $('#profile').scrollTop = 0;
  history.pushState({ profile: handle }, '');
}
function closeProfile() { $('#profile').hidden = true; render(); }
$('#profileClose').addEventListener('click', () => history.back());
window.addEventListener('popstate', () => { if (!$('#profile').hidden) closeProfile(); });

document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => {
  state.tab = t.dataset.tab; save('tab', state.tab); beep('tap'); render(); window.scrollTo(0, 0);
}));

async function start() {
  renderSoundBtn();
  $('#feed').append(el('p', 'hint', '読み込み中…'));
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
    $('#feed').replaceChildren(el('p', 'hint', '投稿を読み込めなかった。つながっているか確かめて、もう一度開いてみて。'));
    return;
  }
  render();
}
start();
