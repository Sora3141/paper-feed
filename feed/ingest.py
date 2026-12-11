#!/usr/bin/env python3
"""成果物版の毎朝の取り込み。

  python3 feed/ingest.py collect   # 論文を集めて feed/work/candidates.json に書く（要約はまだ）
  （ここで Claude が candidates.json の各件に score・q・summary を足す。feed/SUMMARIZE.md の手順）
  python3 feed/ingest.py build     # 要約を入れた候補から artifact/data/ の日ごとのファイルを作る

入り口: arXiv（自分の研究の近く）、OpenAlex（JAIST と、毎日ちがう遠い分野）、Europe PMC（生命科学）、
J-STAGE（日本の学会誌。概要は OpenAlex から DOI で引く）、Semantic Scholar（一文要約と被引用数を足す。失敗してもよい）。
標準ライブラリだけで動く。どの入り口が落ちても、残りで続ける。
"""
import datetime as dt
import json
import random
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ART = ROOT / 'artifact'
DAYS = ART / 'data' / 'days'
IMG = ART / 'img'
WORK = HERE / 'work'
ACCOUNTS = json.loads((HERE / 'accounts.json').read_text(encoding='utf-8'))
UA = 'paper-feed/0.2 (personal reading app)'
FREE = ('creativecommons.org/licenses/by/', 'creativecommons.org/licenses/by-sa/', 'creativecommons.org/publicdomain/zero/')
NS = {'a': 'http://www.w3.org/2005/Atom', 'x': 'http://arxiv.org/schemas/atom'}
TODAY = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()

# 1 日に取る本数
PER_ARXIV = 5           # 自分の近くの分野ごと
PER_JAIST = 5
WORLD_FIELDS_PER_DAY = 4
PER_WORLD = 5
PER_EPMC = 6
JSTAGE_WORDS = ['発酵', '方言', '睡眠', '祭り', '漆', '鉄道', '古文書', '地震', '和菓子', '温泉', '城', '茶',
                '盆栽', '着物', '俳句', '能', '酒', '米', '森林', '漁業', '雪', '火山', '昆虫', '絵巻', '民謡']
JSTAGE_WORDS_PER_DAY = 2
PER_JSTAGE = 4

_last = {}


def get(url, host_wait=0.0, data=None, headers=None, timeout=40):
    host = urllib.parse.urlparse(url).hostname
    wait = host_wait - (time.time() - _last.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    _last[host] = time.time()
    h = {'User-Agent': UA}
    h.update(headers or {})
    req = urllib.request.Request(url, data=data, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode('utf-8', 'replace')


def clean(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ---- arXiv ----
def arxiv(query, n, cat=None):
    q = urllib.parse.urlencode({'search_query': query, 'sortBy': 'submittedDate', 'sortOrder': 'descending', 'max_results': n * 3})
    root = ET.fromstring(get('https://export.arxiv.org/api/query?' + q, 3.1))
    out = []
    for e in root.findall('a:entry', NS):
        prim = e.find('x:primary_category', NS)
        if cat and prim is not None and prim.get('term') != cat:
            continue
        aid = e.find('a:id', NS).text.strip().rsplit('/abs/', 1)[-1]
        base = re.sub(r'v\d+$', '', aid)
        out.append({'id': 'arxiv:' + base, 'version': aid, 'title': clean(e.find('a:title', NS).text),
                    'abstract': clean(e.find('a:summary', NS).text),
                    'authors': [clean(a.find('a:name', NS).text) for a in e.findall('a:author', NS)][:4],
                    'date': e.find('a:published', NS).text[:10], 'url': 'https://arxiv.org/abs/' + base,
                    'source': 'arXiv', 'lang': 'en'})
        if len(out) >= n:
            break
    return out


def arxiv_license(base):
    try:
        x = get('https://oaipmh.arxiv.org/oai?verb=GetRecord&metadataPrefix=arXiv&identifier=oai:arXiv.org:' + base, 3.1)
        m = re.search(r'<license>([^<]+)</license>', x)
        return m.group(1).strip() if m else None
    except Exception:
        return None


def arxiv_figure(version):
    base = f'https://arxiv.org/html/{version}'
    try:
        html = get(base + '/', 3.1)
    except Exception:
        return None
    m = re.search(r'<figure[^>]*class="[^"]*ltx_figure[^"]*"[^>]*>(.*?)</figure>', html, re.S)
    img = m and re.search(r'<img[^>]*src="([^"]+\.(?:png|jpe?g|gif|webp))"', m.group(1), re.I)
    return urllib.parse.urljoin(base, img.group(1)) if img else None


# ---- OpenAlex ----
def openalex_works(filt, n, sample_seed=None):
    params = {'filter': filt + ',has_abstract:true,type:article|preprint', 'per_page': n * 3,
              'select': 'id,doi,title,publication_date,authorships,abstract_inverted_index,primary_location,language,cited_by_count'}
    if sample_seed is None:
        params['sort'] = 'publication_date:desc'
    else:  # 遠い分野は新着の中から無作為に（同じ雑誌ばかりにならないように）
        params['sample'] = n * 3
        params['seed'] = sample_seed
    d = json.loads(get('https://api.openalex.org/works?' + urllib.parse.urlencode(params), 0.3))
    out = []
    for w in d.get('results', []):
        inv = w.get('abstract_inverted_index') or {}
        abstract = clean(' '.join(t for _, t in sorted((p, t) for t, ps in inv.items() for p in ps)))
        if len(abstract) < 250 or not w.get('title'):
            continue
        loc = w.get('primary_location') or {}
        out.append({'id': 'openalex:' + w['id'].rsplit('/', 1)[-1], 'title': clean(re.sub(r'<[^>]+>', '', w['title'])),
                    'abstract': abstract[:2500],
                    'authors': [a['author']['display_name'] for a in w.get('authorships', [])][:4],
                    'date': w.get('publication_date') or '', 'url': w.get('doi') or loc.get('landing_page_url') or w['id'],
                    'venue': ((loc.get('source') or {}).get('display_name')) or '', 'source': 'OpenAlex',
                    'lang': w.get('language') or 'en', 'cites': w.get('cited_by_count', 0)})
        if len(out) >= n:
            break
    return out


def openalex_by_doi(doi):
    try:
        w = json.loads(get('https://api.openalex.org/works/doi:' + urllib.parse.quote(doi), 0.3))
    except Exception:
        return None
    inv = w.get('abstract_inverted_index') or {}
    return clean(' '.join(t for _, t in sorted((p, t) for t, ps in inv.items() for p in ps))) or None


# ---- Europe PMC ----
def europepmc(n):
    since = (TODAY - dt.timedelta(days=4)).isoformat()
    q = f'FIRST_PDATE:[{since} TO {TODAY.isoformat()}] AND HAS_ABSTRACT:y AND LANG:eng'
    url = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?' + urllib.parse.urlencode(
        {'query': q, 'resultType': 'core', 'format': 'json', 'pageSize': 60})
    d = json.loads(get(url, 0.5))
    items = d.get('resultList', {}).get('result', [])
    random.Random(TODAY.toordinal()).shuffle(items)
    out = []
    for r in items:
        ab = clean(re.sub(r'<[^>]+>', ' ', r.get('abstractText', '')))
        if len(ab) < 300:
            continue
        doi = r.get('doi')
        out.append({'id': 'epmc:' + r['source'] + ':' + r['id'], 'title': clean(re.sub(r'<[^>]+>', '', r.get('title', ''))),
                    'abstract': ab[:2500], 'authors': [a.get('fullName', '') for a in (r.get('authorList') or {}).get('author', [])][:4],
                    'date': r.get('firstPublicationDate', ''), 'venue': (r.get('journalInfo') or {}).get('journal', {}).get('title', ''),
                    'url': f'https://doi.org/{doi}' if doi else f'https://europepmc.org/article/{r["source"]}/{r["id"]}',
                    'source': 'Europe PMC', 'lang': 'en'})
        if len(out) >= n:
            break
    return out


# ---- J-STAGE ----
def jstage(word, n):
    url = 'https://api.jstage.jst.go.jp/searchapi/do?' + urllib.parse.urlencode(
        {'service': 3, 'pubyearfrom': TODAY.year - 1, 'count': n * 4, 'text': word})
    root = ET.fromstring(get(url, 1.0))
    ns = {'a': 'http://www.w3.org/2005/Atom', 'prism': 'http://prismstandard.org/namespaces/basic/2.0/'}
    out = []
    for e in root.findall('a:entry', ns):
        doi = e.findtext('prism:doi', default='', namespaces=ns)
        tja = clean(e.findtext('a:article_title/a:ja', default='', namespaces=ns))
        ten = clean(e.findtext('a:article_title/a:en', default='', namespaces=ns))
        link = e.findtext('a:article_link/a:ja', default='', namespaces=ns) or e.findtext('a:article_link/a:en', default='', namespaces=ns)
        if not doi or not (tja or ten):
            continue
        ab = openalex_by_doi(doi)
        if not ab or len(ab) < 150:
            continue
        out.append({'id': 'doi:' + doi.lower(), 'title': tja or ten, 'title_en': ten, 'abstract': ab[:2500],
                    'authors': [clean(x.text) for x in e.findall('a:author/a:ja/a:name', ns)][:4] or
                               [clean(x.text) for x in e.findall('a:author/a:en/a:name', ns)][:4],
                    'date': e.findtext('a:pubyear', default='', namespaces=ns),
                    'venue': clean(e.findtext('a:material_title/a:ja', default='', namespaces=ns)),
                    'url': link or f'https://doi.org/{doi}', 'source': 'J-STAGE', 'lang': 'ja' if tja else 'en',
                    'topic': word})
        if len(out) >= n:
            break
    return out


# ---- Semantic Scholar（あれば足す） ----
def s2_enrich(items):
    ids = []
    for it in items:
        if it['id'].startswith('arxiv:'):
            ids.append('ARXIV:' + it['id'][6:])
        elif it['url'].startswith('https://doi.org/'):
            ids.append('DOI:' + it['url'][16:])
        else:
            ids.append(None)
    real = [i for i in ids if i]
    if not real:
        return
    for attempt in range(3):
        try:
            body = json.dumps({'ids': real}).encode()
            res = json.loads(get('https://api.semanticscholar.org/graph/v1/paper/batch?fields=tldr,citationCount', 1.5,
                                 data=body, headers={'Content-Type': 'application/json'}))
            break
        except Exception as e:
            log(f'  Semantic Scholar 失敗 {attempt + 1}: {e}')
            time.sleep(5 * (attempt + 1))
    else:
        return
    got = dict(zip(real, res))
    for it, i in zip(items, ids):
        r = got.get(i) if i else None
        if r:
            if (r.get('tldr') or {}).get('text'):
                it['tldr'] = r['tldr']['text']
            if r.get('citationCount') is not None:
                it['cites'] = r['citationCount']


def seen_ids():
    s = set()
    for f in DAYS.glob('*.json'):
        for p in json.loads(f.read_text(encoding='utf-8')).get('posts', []):
            s.add(p['id'])
    return s


def collect():
    WORK.mkdir(exist_ok=True)
    seen = seen_ids()
    acc = {a['handle']: a for a in ACCOUNTS}
    cands = []

    def add(handle, items):
        n = 0
        for it in items:
            if it['id'] in seen or any(c['id'] == it['id'] for c in cands):
                continue
            it['account'] = handle
            cands.append(it)
            n += 1
        log(f'{handle:>8}: {n} 件')

    def safe(handle, fn):
        try:
            add(handle, fn())
        except Exception as e:
            log(f'! {handle}: {e}')

    for h in ('cs.CG', 'math.CO', 'cs.DM'):
        safe(h, lambda h=h: arxiv(f'cat:{h}', PER_ARXIV, cat=h))
    safe('fold', lambda: arxiv('abs:origami OR abs:polyomino OR abs:unfolding OR abs:polyhedra OR abs:tiling', PER_ARXIV))
    safe('jaist', lambda: openalex_works('institutions.id:I177738480', PER_JAIST))

    # 遠い分野は毎日ちがう 4 つ（26 日ほどで一回り）
    world = [a for a in ACCOUNTS if a.get('field')]
    k = TODAY.toordinal()
    start = (k * WORLD_FIELDS_PER_DAY) % len(world)
    since = (TODAY - dt.timedelta(days=30)).isoformat()
    for a in [world[(start + i) % len(world)] for i in range(WORLD_FIELDS_PER_DAY)]:
        safe(a['handle'], lambda a=a: openalex_works(
            f'primary_topic.field.id:{a["field"]},from_publication_date:{since},language:en', PER_WORLD, sample_seed=k))
    safe('epmc', lambda: europepmc(PER_EPMC))
    words = [JSTAGE_WORDS[(k * JSTAGE_WORDS_PER_DAY + i) % len(JSTAGE_WORDS)] for i in range(JSTAGE_WORDS_PER_DAY)]
    for w in words:
        safe('jstage', lambda w=w: jstage(w, PER_JSTAGE))

    s2_enrich(cands)

    # arXiv の自由な許諾の論文は図 1 を取っておく（成果物のページは外の画像を読めないので、ファイルとして持つ）
    IMG.mkdir(parents=True, exist_ok=True)
    for c in cands:
        if c['source'] != 'arXiv':
            c.pop('version', None)
            continue
        lic = arxiv_license(c['id'][6:])
        c['license'] = lic
        if lic and any(f in lic for f in FREE):
            src = arxiv_figure(c['version'])
            if src:
                try:
                    req = urllib.request.Request(src, headers={'User-Agent': UA})
                    with urllib.request.urlopen(req, timeout=40) as r:
                        blob = r.read(600_001)
                    if len(blob) <= 600_000:
                        ext = src.rsplit('.', 1)[-1].lower().replace('jpeg', 'jpg')
                        name = re.sub(r'[^A-Za-z0-9.]', '_', c['id'][6:]) + '.' + ext
                        (IMG / name).write_bytes(blob)
                        c['image'] = 'img/' + name
                        c['image_src'] = src
                except Exception as e:
                    log(f'  図を取れない {c["id"]}: {e}')
        c.pop('version', None)

    out = WORK / 'candidates.json'
    out.write_text(json.dumps({'date': TODAY.isoformat(), 'posts': cands}, ensure_ascii=False, indent=1), encoding='utf-8')
    log(f'{len(cands)} 件 → {out}')


def build():
    d = json.loads((WORK / 'candidates.json').read_text(encoding='utf-8'))
    posts = d['posts']
    for p in posts:
        p.setdefault('score', 0)
    DAYS.mkdir(parents=True, exist_ok=True)
    day = d['date']
    # 同じ日に 2 回目を回したときは、朝の分を消さずに足す
    f = DAYS / f'{day}.json'
    if f.exists():
        have = json.loads(f.read_text(encoding='utf-8')).get('posts', [])
        ids = {p['id'] for p in posts}
        posts = [p for p in have if p['id'] not in ids] + posts
    (DAYS / f'{day}.json').write_text(json.dumps({'v': 1, 'date': day, 'posts': posts}, ensure_ascii=False, indent=1), encoding='utf-8')
    days = sorted((f.stem for f in DAYS.glob('*.json')), reverse=True)
    accounts = json.loads((HERE / 'accounts.json').read_text(encoding='utf-8'))
    (ART / 'data' / 'index.json').write_text(json.dumps({'v': 1, 'updated': dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).isoformat(timespec='minutes'),
                                                         'days': days, 'accounts': accounts}, ensure_ascii=False, indent=1), encoding='utf-8')
    done = sum(1 for p in posts if p.get('summary'))
    log(f'{day}: {len(posts)} 件（要約 {done}）→ {DAYS / (day + ".json")}')


if __name__ == '__main__':
    {'collect': collect, 'build': build}[sys.argv[1] if len(sys.argv) > 1 else 'collect']()
