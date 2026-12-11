#!/usr/bin/env python3
"""分野アカウントの投稿（data/posts.json）を作る。

  python3 tools/fetch.py              # 集める → 要約（キーがあれば）→ 書き出す
  python3 tools/fetch.py --per 4      # 1 アカウントあたりの本数

- 論文: arXiv API（分野ごとの新着）と OpenAlex（JAIST の新着）。標準ライブラリだけで動く。
- 図: 自由に使ってよい許諾（CC BY / CC BY-SA / CC0）の arXiv 論文だけ、arXiv の HTML 版から図 1 を取る。
  許諾は arXiv の OAI-PMH で調べる。分からなければ図は付けない。
- 要約: 環境変数 ANTHROPIC_API_KEY があれば Claude で「一行の問い＋短い要約（日本語）」を作る。
  無ければ英語の概要の先頭を使う（画面には「要約前」と出る）。前回の要約は id で引き継ぐ。
- arXiv の頼み（3 秒に 1 回まで）を守る。
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ACCOUNTS = json.loads((ROOT / 'data' / 'accounts.json').read_text(encoding='utf-8'))
OUT = ROOT / 'data' / 'posts.json'
UA = 'paper-feed/0.1 (T.OF... prototype)'
FREE = ('creativecommons.org/licenses/by/', 'creativecommons.org/licenses/by-sa/',
        'creativecommons.org/publicdomain/zero/')
NS = {'a': 'http://www.w3.org/2005/Atom', 'x': 'http://arxiv.org/schemas/atom'}
_last = [0.0]


def get(url, polite=True):
    if polite:  # arXiv は 3 秒に 1 回まで
        wait = 3.1 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode('utf-8', 'replace')


def clean(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def arxiv_new(cat, n):
    q = urllib.parse.urlencode({'search_query': f'cat:{cat}', 'sortBy': 'submittedDate',
                                'sortOrder': 'descending', 'max_results': n * 3})
    root = ET.fromstring(get('https://export.arxiv.org/api/query?' + q))
    out = []
    for e in root.findall('a:entry', NS):
        prim = e.find('x:primary_category', NS)
        if prim is not None and prim.get('term') != cat:
            continue  # 主分野がこのアカウントのものだけ
        abs_url = e.find('a:id', NS).text.strip()
        aid = abs_url.rsplit('/abs/', 1)[-1]
        out.append({
            'id': 'arxiv:' + re.sub(r'v\d+$', '', aid),
            'version': aid,
            'title': clean(e.find('a:title', NS).text),
            'abstract': clean(e.find('a:summary', NS).text),
            'authors': [clean(a.find('a:name', NS).text) for a in e.findall('a:author', NS)][:4],
            'date': e.find('a:published', NS).text[:10],
            'url': 'https://arxiv.org/abs/' + re.sub(r'v\d+$', '', aid),
        })
        if len(out) >= n:
            break
    return out


def arxiv_license(aid):
    url = ('https://oaipmh.arxiv.org/oai?verb=GetRecord&metadataPrefix=arXiv&identifier=oai:arXiv.org:'
           + urllib.parse.quote(aid))
    try:
        m = re.search(r'<license>([^<]+)</license>', get(url))
        return m.group(1).strip() if m else None
    except Exception:
        return None


def arxiv_figure(version):
    base = f'https://arxiv.org/html/{version}/'
    try:
        html = get(base)
    except Exception:
        return None
    m = re.search(r'<figure[^>]*class="[^"]*ltx_figure[^"]*"[^>]*>(.*?)</figure>', html, re.S)
    if not m:
        return None
    img = re.search(r'<img[^>]*src="([^"]+)"', m.group(1))
    if not img or img.group(1).startswith('data:'):
        return None
    # HTML 版の img は「<版>/figures/x.png」の形で、/html/<版> からの相対パスになっている
    return urllib.parse.urljoin(base.rstrip('/'), img.group(1))


def openalex_new(inst, n):
    q = urllib.parse.urlencode({
        'filter': f'institutions.id:{inst},has_abstract:true,type:article|preprint',
        'sort': 'publication_date:desc', 'per_page': n * 2,
        'select': 'id,doi,title,publication_date,authorships,abstract_inverted_index,best_oa_location,primary_location'})
    d = json.loads(get('https://api.openalex.org/works?' + q, polite=False))
    out = []
    for w in d.get('results', []):
        inv = w.get('abstract_inverted_index') or {}
        words = sorted((p, t) for t, ps in inv.items() for p in ps)
        abstract = clean(' '.join(t for _, t in words))
        if len(abstract) < 200 or not w.get('title'):
            continue
        loc = w.get('best_oa_location') or w.get('primary_location') or {}
        url = w.get('doi') or loc.get('landing_page_url') or w['id']
        out.append({
            'id': 'openalex:' + w['id'].rsplit('/', 1)[-1],
            'title': clean(w['title']),
            'abstract': abstract,
            'authors': [a['author']['display_name'] for a in w.get('authorships', [])][:4],
            'date': w.get('publication_date') or '',
            'url': url,
        })
        if len(out) >= n:
            break
    return out


PROMPT = """次の論文を、分野外の大学院生が通学中にスマホで読む「高度な雑学」として紹介する。
JSON だけを返す: {"q": "一行の問い（30字以内、疑問形）", "summary": "何が分かったかを2〜3文、120字以内。専門用語は一言で言い換える"}
誇張しない。概要に書いていないことは書かない。

題: {title}
概要: {abstract}"""


def summarize(p, key):
    body = json.dumps({
        'model': os.environ.get('PAPER_FEED_MODEL', 'claude-haiku-5-5'),
        'max_tokens': 400,
        'messages': [{'role': 'user', 'content': PROMPT.replace('{title}', p['title']).replace('{abstract}', p['abstract'][:3000])}],
    }).encode()
    req = urllib.request.Request('https://api.anthropic.com/v1/messages', data=body, headers={
        'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r:
        text = json.loads(r.read())['content'][0]['text']
    m = re.search(r'\{.*\}', text, re.S)
    j = json.loads(m.group(0))
    return clean(j['q'])[:60], clean(j['summary'])[:240]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--per', type=int, default=3)
    ap.add_argument('--no-figures', action='store_true')
    args = ap.parse_args()

    old = {}
    if OUT.exists():
        for p in json.loads(OUT.read_text(encoding='utf-8')).get('posts', []):
            old[p['id']] = p
    key = os.environ.get('ANTHROPIC_API_KEY')

    posts = []
    for acc in ACCOUNTS:
        try:
            if acc['source'] == 'arxiv':
                items = arxiv_new(acc['query'], args.per)
            else:
                items = openalex_new(acc['query'], args.per)
        except Exception as e:  # 1 つの分野が落ちても全体は止めない。その分野は前回の投稿を残す
            print(f'! {acc["handle"]}: {e}', file=sys.stderr)
            posts += [p for p in old.values() if p.get('account') == acc['handle']]
            continue
        for it in items:
            prev = old.get(it['id'], {})
            it['account'] = acc['handle']
            it.pop('version', None) if acc['source'] != 'arxiv' else None
            if acc['source'] == 'arxiv' and not args.no_figures:
                if 'license' in prev:
                    it['license'], it['image'] = prev.get('license'), prev.get('image')
                else:
                    lic = arxiv_license(it['id'].split(':', 1)[1])
                    it['license'] = lic
                    it['image'] = arxiv_figure(it['version']) if lic and any(f in lic for f in FREE) else None
            it.pop('version', None)
            if prev.get('q'):
                it['q'], it['summary'] = prev['q'], prev['summary']
            elif key:
                try:
                    it['q'], it['summary'] = summarize(it, key)
                except Exception as e:
                    print(f'! 要約できない {it["id"]}: {e}', file=sys.stderr)
            posts.append(it)
            print(f'{acc["handle"]:>12} {it["id"]} {"図" if it.get("image") else "  "} {it["title"][:50]}')

    if not posts:
        sys.exit('投稿が 1 件も集まらなかった。posts.json は書き換えない')
    posts.sort(key=lambda p: p['date'], reverse=True)
    OUT.write_text(json.dumps({'v': 1, 'updated': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'posts': posts},
                              ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{len(posts)} 件 → {OUT}')


if __name__ == '__main__':
    main()
