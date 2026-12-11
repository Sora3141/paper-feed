import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Mark from './Mark.jsx';

// ---- 小物 ----
const ICON = { heart: 'M12 20s-7-4.4-8.6-9A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.6 4C19 15.6 12 20 12 20z', keep: 'M6 3.5h12v17l-6-4.5-6 4.5z', copy: 'M9 9h10v11H9zM5 15V4h10', link: 'M14 4h6v6M20 4l-9 9M18 13.5V20H4V6h6.5' };
const Icon = ({ n }) => <svg className="i" viewBox="0 0 24 24"><path d={ICON[n]} /></svg>;
const safeId = (id) => id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 140);
const httpsOnly = (u) => (typeof u === 'string' && u.startsWith('https://')) ? u : null;
const PREFS0 = { v: 1, follows: [], liked: [], saved: {}, seen: [] };

function ago(d) {
  if (!d) return '';
  if (/^\d{4}$/.test(d)) return d + '年';
  const n = Math.floor((Date.now() - new Date(d + 'T00:00:00+09:00')) / 864e5);
  return n <= 0 ? '今日' : n === 1 ? '昨日' : n < 30 ? n + '日前' : d;
}
const dayLabel = (d) => { const [, m, dd] = d.split('-'); return `${+m}月${+dd}日に届いた論文`; };
// 分野のアイコンは Gemini の絵から切り出した av/<handle>.webp（以前の分野 past には無いので一字のまま）
const hasPic = (acc) => acc && acc.group && acc.group !== 'past';
const Av = ({ acc, size }) => <span className={'av' + (size ? ' ' + size : '')} style={{ background: acc ? acc.color : '#555' }} aria-hidden="true">{hasPic(acc) ? <img src={`./av/${acc.handle}.webp`} alt="" draggable="false" /> : acc ? acc.mark : '?'}</span>;
const Hint = ({ children }) => <p className="hint">{children}</p>;

// 一日の中の並び: 面白さの点の高い順に、同じ分野が続かないように混ぜる。JAIST はおよそ 6 件に 1 件
function mixDay(list) {
  const rest = [...list].sort((x, y) => (y.score || 0) - (x.score || 0));
  const out = []; let last = '', n = 0;
  while (rest.length) {
    const wantJaist = n % 6 === 3;
    let i = rest.findIndex((p) => (p.account === 'jaist') === wantJaist && p.account !== last);
    if (i < 0) i = rest.findIndex((p) => p.account !== last);
    if (i < 0) i = 0;
    const p = rest.splice(i, 1)[0]; out.push(p); last = p.account; n++;
  }
  return out;
}

const Ctx = createContext(null);
const useApp = () => useContext(Ctx);

// ---- 部品 ----
function FollowBtn({ acc }) {
  const { prefs, toggleFollow } = useApp();
  const on = prefs.follows.includes(acc.handle);
  return <button className={'follow' + (on ? ' on' : '')} aria-pressed={on} onClick={(e) => { e.stopPropagation(); toggleFollow(acc.handle); }}>{on ? 'フォロー中' : 'フォロー'}</button>;
}

function AcctRow({ a }) {
  const { openProf } = useApp();
  return (
    <div className="acct">
      <button className="who" onClick={() => openProf(a.handle)}>
        <Av acc={a} />
        <span className="n"><b>{a.name}</b><span className="handle">@{a.handle}</span><span className="bio">{a.bio}</span></span>
      </button>
      <FollowBtn acc={a} />
    </div>
  );
}

function Card({ p }) {
  const { by, sumOf, openProf, prefs, setLike, setKeep, toast, sample, crowdSummarize } = useApp();
  const acc = by.get(p.account);
  const m = sumOf(p);
  const liked = prefs.liked.includes(p.id);
  const kept = !!prefs.saved[p.id];
  const [pops, setPops] = useState([]);
  const [busy, setBusy] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const last = useRef(0);
  const pop = () => { const k = Date.now() + Math.random(); setPops((a) => [...a, k]); setTimeout(() => setPops((a) => a.filter((x) => x !== k)), 700); };
  const href = httpsOnly(p.url);
  const tapBody = () => {
    const t = Date.now();
    if (t - last.current < 320) { if (!liked) setLike(p, true); pop(); last.current = 0; } else last.current = t;
  };
  const summarize = async (e) => { e.stopPropagation(); setBusy(true); const ok = await crowdSummarize(p); if (!ok) setBusy(false); };
  const copy = async () => { try { await navigator.clipboard.writeText(`${m ? m.q + '\n' : ''}${p.title}\n${p.url}`); toast('リンクをコピーした'); } catch { toast('コピーできなかった'); } };
  const lic = /by-sa/.test(p.license) ? 'CC BY-SA' : /zero/.test(p.license) ? 'CC0' : 'CC BY';
  const au = p.authors && p.authors.length ? p.authors[0] + (p.authors.length > 1 ? ' ほか' : '') : '';
  const pm = [au, p.venue || p.source, p.cites ? `被引用 ${p.cites}` : ''].filter(Boolean).join(' ・ ');
  const Paper = href ? 'a' : 'div';
  return (
    <article className="post">
      <div className="phead">
        <button className="side" aria-label={(acc ? acc.name : p.account) + ' のページ'} onClick={() => openProf(p.account)}><Av acc={acc} size="sm" /></button>
        <div className="who2">
          <button className="name" onClick={() => openProf(p.account)}>{acc ? acc.name : p.account}</button>
          <span className="handle">@{p.account} ・ {ago(p.date)}</span>
        </div>
        {m && <span className="ai" title={m.by ? `${m.by}のClaudeが要約` : 'Claudeが概要から要約'}>AI要約</span>}
      </div>
      <div className="body" onClick={tapBody}>
        {m ? <><p className="q jp">{m.q}</p><p className="txt jp">{m.summary}</p></> : <>
          <p className="q jp">{p.title}</p>
          <p className="txt raw">{(p.tldr || p.abstract || '').slice(0, 240) + '…'}</p>
          {sample && <button className="pill" style={{ margin: '8px 0 2px' }} disabled={busy} onClick={summarize}>{busy ? '要約しています…' : 'Claudeで要約して投稿'}</button>}
        </>}
        {p.image && imgOk && (
          <figure className="fig">
            <img src={p.image} alt={`「${p.title}」の図1`} loading="lazy" onError={() => setImgOk(false)} />
            <figcaption>図: arXiv より（{lic}）</figcaption>
          </figure>
        )}
        {pops.map((k) => <span key={k} className="pop"><Icon n="heart" /></span>)}
      </div>
      <Paper className="paper" {...(href ? { href, target: '_blank', rel: 'noopener' } : {})}>
        <span className="pt">{p.title}</span>
        {pm && <span className="pm">{pm}</span>}
        {m && m.by && <span className="pm">要約: {m.by}のClaude</span>}
        {href && <span className="go">論文を読む ↗</span>}
      </Paper>
      <div className="acts">
        <button className={'act like' + (liked ? ' on' : '')} aria-label="いいね" aria-pressed={liked} onClick={() => { setLike(p, !liked); if (!liked) pop(); }}><Icon n="heart" /></button>
        <button className="act" aria-label="リンクをコピー" onClick={copy}><Icon n="copy" /></button>
        <span className="sp" />
        <button className={'act keep' + (kept ? ' on' : '')} aria-label="保存" aria-pressed={kept} onClick={() => { setKeep(p, !kept); toast(!kept ? '保存した' : '保存から外した'); }}><Icon n="keep" /></button>
      </div>
    </article>
  );
}

const Skel = ({ n = 3 }) => Array.from({ length: n }, (_, k) => <div className="skel" key={k} aria-hidden="true"><i /><i /><i /><i /></div>);

// 下まで来たら前の日を読む（X の流れ方）
function More({ next }) {
  const { loadDay } = useApp();
  const [state, setState] = useState('idle');
  const ref = useRef(null);
  const go = useCallback(async () => {
    setState('loading');
    const ok = await loadDay(next);
    setState(ok ? 'idle' : 'fail');
  }, [loadDay, next]);
  useEffect(() => {
    if (state !== 'idle' || !ref.current) return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) go(); }, { rootMargin: '600px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [state, go]);
  if (state === 'fail') return <button className="pill more" onClick={go}>読み込めなかった。もう一度</button>;
  return <div ref={ref}><Skel n={2} /></div>;
}

// 分野をえらぶ並び（初めての画面とフォロー0件のとき）
function PickGrid() {
  const { accounts, prefs, toggleFollow } = useApp();
  return (
    <div className="grid">
      {accounts.filter((a) => a.group !== 'past').map((a) => {
        const on = prefs.follows.includes(a.handle);
        return (
          <button key={a.handle} className={'tile' + (on ? ' on' : '')} style={{ '--c': a.color }} aria-pressed={on} onClick={() => toggleFollow(a.handle)}>
            <Av acc={a} size="tl" /><b>{a.name}</b><span className="s jp">{a.bio}</span>
            {on && <span className="f">✓ フォロー中</span>}
          </button>
        );
      })}
    </div>
  );
}

function Pick({ done }) {
  const { prefs } = useApp();
  const n = prefs.follows.length;
  return <>
    <div className="pick" role="dialog" aria-label="分野をえらぶ">
      <Mark size={64} className="mark big" />
      <h2 className="jp">気になる分野をフォローしよう</h2>
      <p className="jp">フォローした分野は「フォロー中」に、していない分野は「別の世界」に流れる。あとで「さがす」からいつでも変えられる。</p>
      <PickGrid />
    </div>
    <div className="pickbar">
      <button className="pill" onClick={done}>あとで</button>
      <button className="pill solid" onClick={done}>{n ? `${n} 分野ではじめる` : 'このままはじめる'}</button>
    </div>
  </>;
}

// ---- 画面 ----
function Home() {
  const { feed, prefs, loaded, posts, feedable, days, openPick } = useApp();
  const f = new Set(prefs.follows);
  if (feed === 'following' && !f.size) return <>
    <Hint>まだ何もフォローしていない。気になる分野をフォローすると、ここに流れる。</Hint>
    <button className="pill solid more" onClick={openPick}>分野をえらぶ</button>
  </>;
  const blocks = loaded.map((day) => {
    let list = feedable(posts.filter((p) => p._day === day));
    if (feed === 'following') list = list.filter((p) => f.has(p.account));
    if (feed === 'world') list = list.filter((p) => !f.has(p.account)); // フォローしていない分野だけ
    if (!list.length) return null;
    return <section key={day}><h2 className="day">{dayLabel(day)}</h2>{mixDay(list).map((p) => <Card key={p.id} p={p} />)}</section>;
  }).filter(Boolean);
  const rest = days.filter((d) => !loaded.includes(d));
  return <>
    {feed === 'world' && <p className="lead">フォローしていない分野だけが流れる。ふだん読まない論文に出会う場所。</p>}
    {blocks.length ? blocks : <Hint>まだ投稿がない。</Hint>}
    {rest.length ? <More key={rest[0]} next={rest[0]} /> : <p className="end">ここまで。また明日の朝に新しい論文が届く。</p>}
  </>;
}

function Search() {
  const { query, setQuery, accounts, posts, shown, postsOf, sumOf, prefs, openProf, live } = useApp();
  const q = query.trim().toLowerCase();
  let out;
  if (!q) {
    out = [['jaist', 'JAIST'], ['world', 'すべての分野']].map(([g, t]) => (
      <div key={g}>
        <h2 className="sec">{t}</h2>
        <div className="grid">
          {accounts.filter((a) => a.group === g).map((a) => (
            <button key={a.handle} className="tile" style={{ '--c': a.color }} onClick={() => openProf(a.handle)}>
              <Av acc={a} size="tl" /><b>{a.name}</b><span className="s">{shown(postsOf(a.handle)).length} 件の投稿</span>
              {prefs.follows.includes(a.handle) && <span className="f">フォロー中</span>}
            </button>
          ))}
        </div>
      </div>
    ));
  } else {
    const accs = accounts.filter((a) => a.group !== 'past' && (a.name + a.handle + a.bio).toLowerCase().includes(q));
    const hits = posts.filter(live).filter((p) => { const m = sumOf(p) || {}; return [m.q, m.summary, p.title, p.title_en, p.abstract, p.venue].join(' ').toLowerCase().includes(q); }).slice(0, 60);
    out = accs.length + hits.length
      ? <>{accs.map((a) => <AcctRow key={a.handle} a={a} />)}{hits.map((p) => <Card key={p.id} p={p} />)}</>
      : <Hint>見つからなかった。読み込んだ日の中だけをさがしている。</Hint>;
  }
  return <>
    <div className="search"><input type="search" placeholder="論文や分野をさがす" aria-label="論文や分野をさがす" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
    <div>{out}</div>
  </>;
}

function Saved() {
  const { prefs, posts, savedTab, setSavedTab } = useApp();
  const saved = Object.values(prefs.saved).sort((a, b) => (b.at || 0) - (a.at || 0));
  const likedIds = [...prefs.liked].reverse();
  const liked = likedIds.map((id) => posts.find((p) => p.id === id) || (prefs.saved[id] || null)).filter(Boolean);
  return <>
    <div className="tabs2" role="tablist">
      {[['saved', `保存 ${saved.length}`], ['liked', `いいね ${likedIds.length}`]].map(([k, t]) => (
        <button key={k} role="tab" aria-selected={savedTab === k} className={'pill' + (savedTab === k ? ' on' : '')} onClick={() => setSavedTab(k)}>{t}</button>
      ))}
    </div>
    {savedTab === 'saved'
      ? (!saved.length ? <Hint>投稿の右下のしおりを押すと、ここにたまる。</Hint>
        : saved.map((s) => <Card key={s.id} p={posts.find((p) => p.id === s.id) || s} />))
      : <>
        {!likedIds.length && <Hint>ハートを押すか、投稿を二回たたくと、ここにたまる。</Hint>}
        {liked.map((p) => <Card key={p.id} p={p} />)}
        {likedIds.length > liked.length && <Hint>ほか {likedIds.length - liked.length} 件は、まだ読み込んでいない日の投稿。</Hint>}
      </>}
  </>;
}

function Me() {
  const { prefs, myName, db, accounts, setMode, upd, openSaved, openPick } = useApp();
  const mode = prefs.mode || 'light';
  const fl = accounts.filter((a) => prefs.follows.includes(a.handle));
  return <>
    <div className="me">
      <div className="cover" /><span className="av big">自</span><h2 className="pname">{myName || 'あなた'}</h2>
      <div className="stats">
        <button className="stat" onClick={openPick}><b>{prefs.follows.length}</b>フォロー中</button>
        <button className="stat" onClick={() => openSaved('liked')}><b>{prefs.liked.length}</b>いいね</button>
        <button className="stat" onClick={() => openSaved('saved')}><b>{Object.keys(prefs.saved).length}</b>保存</button>
      </div>
    </div>
    <div className="modes">
      <span>表示</span>
      {[['light', 'ライト'], ['dark', 'ダーク'], ['auto', '端末に合わせる']].map(([k, t]) => (
        <button key={k} className={'pill' + (mode === k ? ' on' : '')} aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>
      ))}
    </div>
    <p className="note">{db ? 'フォロー・いいね・保存は、あなただけが見られる場所に保存している。別の端末で開いても同じ。' : 'サインインしていないので、フォロー・いいね・保存はこのブラウザにだけ残る。'}</p>
    <p className="note">要約はClaudeが論文の概要から作ったもの（投稿に「AI要約」と出る）。言い過ぎや間違いがありうるので、気になったら論文のカードから原文を読んでほしい。論文は arXiv の全分類・OpenAlex の全分野・Europe PMC・J-STAGE から毎朝少しずつ集めている。{upd && `最終更新 ${upd}。`}</p>
    <h2 className="sec">フォロー中</h2>
    {!fl.length && <Hint>まだ何もフォローしていない。</Hint>}
    {fl.map((a) => <AcctRow key={a.handle} a={a} />)}
  </>;
}

function Stories() {
  const { storyAccs, unseen, openStory } = useApp();
  return (
    <div className="stories" aria-label="今日の論文">
      {storyAccs.map((a) => (
        <button key={a.handle} className={'chip' + (unseen(a.handle) ? ' new' : '')} aria-label={a.name + ' の論文'} onClick={() => openStory(a.handle)}>
          <span className="ring"><Av acc={a} size="st" /></span><span>{a.name}</span>
        </button>
      ))}
    </div>
  );
}

function Profile({ h, onBack }) {
  const { by, postsOf, shown, sumOf } = useApp();
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [h]);
  const a = by.get(h);
  const ps = postsOf(h);
  const sorted = [...ps].sort((x, y) => (sumOf(y) ? 1 : 0) - (sumOf(x) ? 1 : 0) || (y._day > x._day ? 1 : -1));
  return (
    <div className="sheet" ref={ref}>
      <div className="bar"><button className="ib" aria-label="戻る" onClick={onBack}>←</button><b>{a.name}</b></div>
      <div className="inner">
        <div className="pcover" style={{ background: a.color }} />
        <div className="prow"><Av acc={a} size="big" /><FollowBtn acc={a} /></div>
        <h2 className="pname">{a.name}</h2>
        <span className="handle">@{a.handle}</span>
        <p className="pbio jp">{a.bio}</p>
        <p className="psrc">{shown(ps).length} 件の投稿 ・ 要約待ち {ps.length - shown(ps).length} 件</p>
        {sorted.map((p) => <Card key={p.id} p={p} />)}
        {!ps.length && <p className="end">読み込んだ日にはまだ投稿がない。</p>}
      </div>
    </div>
  );
}

function Story({ st, setSt, close }) {
  const { by, feedable, postsOf, sumOf, prefs, markSeen, setKeep, openProf, toast } = useApp();
  const h = st.list[st.a], acc = by.get(h), ps = feedable(postsOf(h)), p = ps[st.i];
  const m = p && sumOf(p);
  const [imgOk, setImgOk] = useState(true);
  const bodyRef = useRef(null);
  const touch = useRef(null);
  useEffect(() => { setImgOk(true); if (bodyRef.current) bodyRef.current.scrollTop = 0; if (p) markSeen(p.id); }, [p && p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = useCallback((d) => {
    setSt((s) => {
      let { a, i } = s; i += d;
      const n = feedable(postsOf(s.list[a])).length;
      if (i >= n) { a++; i = 0; if (a >= s.list.length) { setTimeout(() => { close(); toast('ストーリーはここまで'); }); return s; } }
      else if (i < 0) { if (a === 0) return { ...s, i: 0 }; a--; i = feedable(postsOf(s.list[a])).length - 1; }
      return { ...s, a, i };
    });
  }, [feedable, postsOf, setSt, close, toast]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [step, close]);
  if (!p || !m) return null;
  const kept = !!prefs.saved[p.id];
  const href = httpsOnly(p.url);
  // 左の 3 分の 1 を押すと前へ、ほかは次へ（Instagram と同じ）。ボタンとリンクはそのまま
  const tap = (e) => {
    if (e.target.closest('button,a')) return;
    const r = e.currentTarget.getBoundingClientRect();
    step(e.clientX - r.left < r.width / 3 ? -1 : 1);
  };
  // 下へ払うと閉じる、横へ払うと送る
  const ts = (e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; };
  const te = (e) => {
    if (!touch.current) return;
    const t = e.changedTouches[0], dx = t.clientX - touch.current.x, dy = t.clientY - touch.current.y; touch.current = null;
    if (dy > 90 && Math.abs(dx) < 60 && (!bodyRef.current || bodyRef.current.scrollTop <= 0)) close();
    else if (Math.abs(dx) > 70 && Math.abs(dy) < 50) step(dx < 0 ? 1 : -1);
  };
  return (
    <div className="story" role="dialog" aria-label={acc.name + ' のストーリー'} onTouchStart={ts} onTouchEnd={te}>
      <div className="bars">{ps.map((_, k) => <span key={k} className={k <= st.i ? 'd' : ''} />)}</div>
      <div className="shead">
        <button className="swho" onClick={() => { close(); openProf(h); }}><Av acc={acc} size="sm" /><b>{acc.name}</b><span className="handle">{ago(p.date)}</span></button>
        <button className="ib" aria-label="閉じる" onClick={close}>×</button>
      </div>
      <div className="sbody" ref={bodyRef} style={{ '--c': acc.color }} onClick={tap}>
        <p className="sq jp">{m.q}</p>
        {p.image && imgOk && <img className="simg" src={p.image} alt={`「${p.title}」の図1`} onError={() => setImgOk(false)} />}
        <p className="stx jp">{m.summary}</p>
        <div className="sacts">
          <button className="pill" onClick={() => { setKeep(p, !kept); toast(!kept ? '保存した' : '保存から外した'); }}>{kept ? '保存ずみ' : '保存'}</button>
          {href && <a className="pill solid" href={href} target="_blank" rel="noopener">論文を読む ↗</a>}
        </div>
      </div>
      <button className="sr" onClick={() => step(-1)}>前へ</button>
      <button className="sr" onClick={() => step(1)}>次へ</button>
    </div>
  );
}

const DOCK = [
  ['home', 'ホーム', <><path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" /></>],
  ['search', 'さがす', <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>],
  ['saved', '保存', <><path d="M6 3.5h12v17l-6-4.5-6 4.5z" /></>],
  ['me', '自分', <><circle cx="12" cy="8.5" r="4" /><path d="M4 20.5c1.5-4 4.5-5.5 8-5.5s6.5 1.5 8 5.5" /></>],
];

// ---- 本体 ----
export default function App() {
  const [accounts, setAccounts] = useState([]);
  const [days, setDays] = useState([]);
  const [loaded, setLoaded] = useState([]);
  const [posts, setPosts] = useState([]);
  const [crowd, setCrowd] = useState(() => new Map());
  const [names, setNames] = useState({});
  const [myName, setMyName] = useState('');
  const [view, setView] = useState('home');
  const [feed, setFeed] = useState('all');
  const [query, setQuery] = useState('');
  const [prefs, setPrefsRaw] = useState(() => { try { const v = JSON.parse(localStorage.getItem('paper-feed.prefs') || 'null'); if (v && v.v === 1) return v; } catch { /* 端末に無い */ } return PREFS0; });
  const [conn, setConn] = useState({ db: null, uid: null, sample: null });
  const [upd, setUpd] = useState('');
  const [fail, setFail] = useState(false);
  const [ready, setReady] = useState(false);
  const [prof, setProf] = useState(null);
  const [st, setSt] = useState(null);
  const [toastText, setToastText] = useState('');
  const [hideTop, setHideTop] = useState(false);
  const [savedTab, setSavedTab] = useState('saved');
  const [pickOpen, setPickOpen] = useState(false);
  const pos = useRef({});

  const by = useMemo(() => new Map(accounts.map((a) => [a.handle, a])), [accounts]);
  const connRef = useRef(conn); connRef.current = conn;
  const loadedRef = useRef(new Set());
  const saveTimer = useRef(0);
  const toastTimer = useRef(0);

  const toast = useCallback((t) => { setToastText(t); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToastText(''), 1700); }, []);

  // ---- 自分の記録（db に本人だけの文書。使えなければ端末内） ----
  const persist = useCallback((v) => {
    try { localStorage.setItem('paper-feed.prefs', JSON.stringify(v)); } catch { /* 端末に残せない */ }
    const { db, uid } = connRef.current;
    if (!db || !uid) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { db.doc('data/users/' + uid + '/prefs').set(v).catch(() => {}); }, 600);
  }, []);
  const setPrefs = useCallback((fn) => { setPrefsRaw((old) => { const v = fn(old); persist(v); return v; }); }, [persist]);

  // 表示: ライト（既定）・ダーク・端末に合わせる
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const put = () => { document.documentElement.dataset.mode = prefs.mode === 'dark' || (prefs.mode === 'auto' && mq.matches) ? 'dark' : 'light'; };
    put();
    if (prefs.mode !== 'auto') return undefined;
    mq.addEventListener('change', put); return () => mq.removeEventListener('change', put);
  }, [prefs.mode]);
  // 初めて開いたとき（フォロー 0 件で、まだ選んだことがない）だけ分野選びを出す。選んでいる間は閉じない
  useEffect(() => { if (ready && !prefs.onboarded && !prefs.follows.length) setPickOpen(true); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const showPick = ready && pickOpen;
  useEffect(() => { document.body.classList.toggle('lock', !!(prof || st || showPick)); }, [prof, st, showPick]);
  useEffect(() => {
    let lastY = 0;
    const on = () => { const y = scrollY; setHideTop(y > lastY && y > 120); lastY = y; };
    addEventListener('scroll', on, { passive: true }); return () => removeEventListener('scroll', on);
  }, []);

  // 要約: 取り込みのときの要約か、誰かが足した要約
  const sumOf = useCallback((p) => {
    if (p.summary) return { q: p.q, summary: p.summary, by: null };
    const c = crowd.get(safeId(p.id));
    return c ? { q: c.q, summary: c.summary, by: (c.by && names[c.by]) || 'だれか' } : null;
  }, [crowd, names]);
  const postsOf = useCallback((h) => posts.filter((p) => p.account === h), [posts]);
  const shown = useCallback((list) => list.filter((p) => sumOf(p)), [sumOf]);
  // 以前の分野（group past）は、もう新しく取らないので出さない（2026-12-11 オーナー）。保存・いいねからは見られる
  const live = useCallback((p) => { const a = by.get(p.account); return !!a && a.group !== 'past'; }, [by]);
  // タイムラインとストーリーには面白さの点が 2 以上のものだけ流す（1 はプロフィールでだけ見える）
  const feedable = useCallback((list) => shown(list).filter((p) => live(p) && !(p.score >= 1 && p.score < 2)), [shown, live]);

  const unseen = useCallback((h) => feedable(postsOf(h)).some((p) => !prefs.seen.includes(p.id)), [feedable, postsOf, prefs.seen]);
  const storyAccs = useMemo(() => {
    const f = new Set(prefs.follows);
    return accounts.filter((a) => feedable(postsOf(a.handle)).length).sort((a, b) => (unseen(b.handle) - unseen(a.handle)) || (f.has(b.handle) - f.has(a.handle)));
  }, [accounts, feedable, postsOf, unseen, prefs.follows]);

  const loadDay = useCallback(async (d) => {
    if (loadedRef.current.has(d)) return true;
    try {
      const j = await fetch('data/days/' + d + '.json', { cache: 'no-cache' }).then((r) => r.json());
      loadedRef.current.add(d);
      const add = (j.posts || []).map((p) => ({ ...p, _day: d, image: p.image && /^img\/[\w.-]+$/.test(p.image) ? p.image : null }));
      setPosts((old) => [...old, ...add]);
      setLoaded((old) => [...old, d].sort().reverse());
      return true;
    } catch { return false; }
  }, [toast]);

  const crowdSummarize = useCallback(async (p) => {
    const { sample, db, uid } = connRef.current;
    if (!sample) { toast('この画面ではClaudeを呼べない'); return false; }
    const prompt = `次の論文を、分野外の大学院生が通学中にスマホで読む「高度な雑学」として紹介する。\nJSONだけを返す: {"q":"一行の問い（30字以内、疑問形）","summary":"何が分かったか・何をしたかを2〜3文、120字以内。専門用語は一言で言い換える"}\n誇張しない。概要に書いていないことは書かない。\n\n題: ${p.title}\n概要: ${(p.abstract || '').slice(0, 2500)}`;
    try {
      const r = await sample.json(prompt, { modelTier: 'quick' });
      const q = String(r.q || '').slice(0, 60), summary = String(r.summary || '').slice(0, 260);
      if (!q || !summary) throw new Error('empty');
      const doc = { id: p.id, q, summary, at: Date.now(), by: uid || null };
      setCrowd((old) => new Map(old).set(safeId(p.id), doc));
      if (db) await db.doc('summaries/' + safeId(p.id)).set(doc).catch(() => toast('保存できなかった（この画面だけに出る）'));
      toast('要約して投稿した');
      return true;
    } catch (e) {
      toast(e && e.code === 'rate_limited' ? '少し待ってからもう一度' : e && e.code === 'not_granted' ? 'Claudeの利用が許可されていない' : '要約できなかった');
      return false;
    }
  }, [toast]);

  // ---- 読み込みと接続 ----
  useEffect(() => {
    let dead = false;
    async function connect() {
      try {
        const [db, user, sample] = await Promise.all([window.claude.use('db'), window.claude.use('user'), window.claude.use('sample')]);
        let uid = null;
        if (user) {
          try {
            uid = await user.id(); const me = await user.me(); const nm = (me && me.name) || '';
            setMyName(nm); if (uid) setNames((o) => ({ ...o, [uid]: nm || 'あなた' }));
          } catch { /* 名前なしで続ける */ }
        }
        if (dead) return;
        connRef.current = { db, uid, sample }; setConn(connRef.current);
        if (db) {
          db.collection('summaries').onSnapshot(async (snap) => {
            const m = new Map();
            snap.docs.forEach((d) => { const x = d.data(); if (x && x.q && x.summary) m.set(d.id, x); });
            setCrowd((old) => { const n = new Map(old); m.forEach((v, k) => n.set(k, v)); return n; });
            const ids = [...new Set([...m.values()].map((x) => x.by).filter(Boolean))];
            if (user && ids.length) { try { const ps = await user.profiles(ids); setNames((o) => { const n = { ...o }; ids.forEach((i) => { if (ps[i] && ps[i].name) n[i] = ps[i].name; }); return n; }); } catch { /* 名前なし */ } }
          }, () => {});
          if (uid) {
            const snap = await db.doc('data/users/' + uid + '/prefs').get();
            if (snap.exists && snap.data().v === 1) { const d = snap.data(); setPrefsRaw({ ...d, saved: { ...d.saved } }); if (d.onboarded || (d.follows && d.follows.length)) setPickOpen(false); }
            else if (!snap.metadata || snap.metadata.fromCache === false) setPrefs((v) => v);
          }
        }
      } catch { /* つながらなくても読める */ }
    }
    (async () => {
      try {
        // データは毎朝同じ名前で差し替えるので、古いキャッシュを使わず確かめる
        const idx = await fetch('data/index.json', { cache: 'no-cache' }).then((r) => r.json());
        if (dead) return;
        setAccounts(idx.accounts); setDays(idx.days || []);
        if (idx.updated) setUpd(idx.updated.slice(5, 16).replace('-', '/').replace('T', ' '));
        for (const d of (idx.days || []).slice(0, 2)) await loadDay(d);
      } catch { setFail(true); return; }
      setReady(true);
      if (window.claude && window.claude.use) connect();
    })();
    return () => { dead = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const api = {
    accounts, by, days, loaded, posts, prefs, feed, query, setQuery, myName, db: conn.db, sample: conn.sample, upd, savedTab, setSavedTab,
    openSaved: (k) => { setSavedTab(k); pickView('saved'); },
    openPick: () => setPickOpen(true),
    sumOf, postsOf, shown, feedable, live, unseen, storyAccs, loadDay, toast, crowdSummarize,
    openProf: (h) => { if (by.has(h)) setProf(h); },
    openStory: (h) => {
      const list = storyAccs.map((a) => a.handle);
      const i = Math.max(0, feedable(postsOf(h)).findIndex((p) => !prefs.seen.includes(p.id)));
      setSt({ list, a: Math.max(0, list.indexOf(h)), i });
    },
    toggleFollow: (h) => setPrefs((v) => ({ ...v, follows: v.follows.includes(h) ? v.follows.filter((x) => x !== h) : [...v.follows, h] })),
    setLike: (p, on) => setPrefs((v) => ({ ...v, liked: on ? [...new Set([...v.liked, p.id])] : v.liked.filter((x) => x !== p.id) })),
    setKeep: (p, on) => setPrefs((v) => {
      const saved = { ...v.saved };
      if (on) { const m = sumOf(p) || {}; saved[p.id] = { id: p.id, account: p.account, title: p.title, q: m.q || '', summary: m.summary || '', url: p.url, date: p.date, authors: p.authors || [], at: Date.now() }; }
      else delete saved[p.id];
      return { ...v, saved };
    }),
    markSeen: (id) => setPrefs((v) => v.seen.includes(id) ? v : { ...v, seen: [...v.seen.slice(-1500), id] }),
    setMode: (k) => setPrefs((v) => ({ ...v, mode: k })),
  };
  const closeStory = useCallback(() => setSt(null), []);

  // タブごとに読んでいた位置を覚える。同じタブをもう一度押すと先頭へ（X と同じ）
  function pickView(k) {
    if (prof) { setProf(null); if (view === k) return; }
    if (view === k) { scrollTo({ top: 0, behavior: 'smooth' }); return; }
    pos.current[view] = scrollY; setView(k);
  }
  useLayoutEffect(() => { scrollTo(0, pos.current[view] || 0); }, [view]);
  const donePick = () => { setPrefs((v) => ({ ...v, onboarded: true })); setPickOpen(false); };
  const pickFeed = (k) => { setFeed(k); scrollTo(0, 0); };
  const View = { home: Home, search: Search, saved: Saved, me: Me }[view];

  return (
    <Ctx.Provider value={api}>
      <main className="app">
        <header className={'top' + (hideTop ? ' hide' : '')}>
          <div className="row"><h1 className="logo"><Mark size={22} />PAPER FEED</h1></div>
          {view === 'home' && (
            <div className="seg" role="tablist">
              {[['all', 'おすすめ'], ['following', 'フォロー中'], ['world', '別の世界']].map(([k, t]) => (
                <button key={k} role="tab" className={feed === k ? 'on' : ''} aria-selected={feed === k} onClick={() => pickFeed(k)}>{t}</button>
              ))}
            </div>
          )}
        </header>
        {view === 'home' && ready && <Stories />}
        <section aria-live="polite">
          {fail ? <Hint>投稿を読み込めなかった。少しあとで開き直してほしい。</Hint> : !ready ? <Skel n={4} /> : <View />}
        </section>
      </main>

      <nav className="dock" aria-label="メニュー">
        {DOCK.map(([k, t, d]) => (
          <button key={k} data-v={k} aria-label={t} className={view === k ? 'on' : ''} aria-current={view === k ? 'page' : undefined} onClick={() => pickView(k)}>
            <svg className="i" viewBox="0 0 24 24" aria-hidden="true">{d}</svg>
          </button>
        ))}
      </nav>

      {prof && by.has(prof) && <Profile h={prof} onBack={() => setProf(null)} />}
      {showPick && <Pick done={donePick} />}
      {st && <Story st={st} setSt={setSt} close={closeStory} />}
      {toastText && <div className="toast">{toastText}</div>}
    </Ctx.Provider>
  );
}
