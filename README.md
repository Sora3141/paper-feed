# PAPER FEED — 分野がつぶやく論文SNS

分野のアカウントが毎朝、新しい論文を要約して投稿する。すき間時間で高度な雑学を。

## 🔗 リンク

- 遊ぶ: https://sora3141.github.io/paper-feed/
- ソース: https://github.com/Sora3141/paper-feed

## 遊び方

- 分野がアカウントになっていて、毎朝その分野の新しい論文を「投稿」する（例: @math.CO 組合せ論、@cs.CG 計算幾何、@jaist JAIST新着）。
- 下のタブ: ホーム／さがす（分野の一覧と検索）／保存（あとで読む）／自分（フォロー中の分野、効果音）。
- ホームの上で「おすすめ」（全分野）と「フォロー中」を切り替える。その下の丸い列はストーリーで、分野ごとの今日の論文を 1 枚ずつ見られる（右を押すと次、左で前）。
- 投稿は「一行の問い＋短い要約」。自由に使ってよい許諾の論文だけ図1が付く。本文を二回すばやく押すと「おもしろい」。
- 行動: ♡ おもしろい、しおり（あとで読む）、共有、論文へ。フォロー・♡・保存はこの端末にだけ保存する。
- タイムラインの最後は「今日の投稿はここまで」。無限には流れない。
- 見た目は SNS の定番の作り（下のタブ、ストーリー、二回押し）を使い、特定の SNS のロゴ・アイコン・色は使わない。

## アプリとして入れる（PWA）

- iPhone / iPad: Safari で開き、共有 → 「ホーム画面に追加」
- Android / PC の Chrome・Edge: 画面の「アプリにする」ボタン、またはアドレスバーのインストールボタン

## 開発

ビルド不要。フォルダをそのまま静的サーバで開く。

```sh
python3 -m http.server 8000   # → http://localhost:8000/
```

### 投稿データを作る

```sh
python3 tools/fetch.py --per 3                     # 英語の概要のまま
ANTHROPIC_API_KEY=... python3 tools/fetch.py       # Claude で日本語の要約を付ける
```

- 分野アカウントは `data/accounts.json`（`source` は `arxiv` か `openalex`）。投稿は `data/posts.json`。
- 論文: arXiv API（分野の新着、主分野がその分野のものだけ）と OpenAlex（JAIST の新着）。
- 図: arXiv の OAI-PMH で許諾を調べ、CC BY / CC BY-SA / CC0 の論文だけ、arXiv の HTML 版の図1を直接表示する（保存はしない）。図の下に出典と許諾、「論文の情報」に題と著者を出す。
- 要約は id ごとに引き継ぐので、2 回目からは新しい論文の分だけ API を呼ぶ。
- arXiv の頼みどおり 3 秒に 1 回しか問い合わせない。
- 1 つの分野の取得に失敗したら、その分野は前回の投稿を残す。全部失敗したら posts.json を書き換えない。

### 毎朝の自動更新

`.github/workflows/daily.yml` が毎日 6:00（日本時間）に `tools/fetch.py` を動かし、変わっていれば `data/posts.json` をコミットする（GitHub Actions の画面から手でも動かせる）。
日本語の要約を付けるには、リポジトリの Settings → Secrets and variables → Actions に `ANTHROPIC_API_KEY` を入れる。無ければ新しい投稿は英語の概要のまま出る。

## データ

端末の外には何も保存しない。localStorage（キーは `paper-feed.` で始まる）:

| キー | 中身 |
|---|---|
| `paper-feed.follows` | フォローしている分野の handle の配列 |
| `paper-feed.liked` | ♡ を付けた投稿の id の配列 |
| `paper-feed.saved` | ☆ を付けた投稿（id → 投稿そのもの。データが入れ替わっても残すため） |
| `paper-feed.seen` | ストーリーで見た投稿の id の配列 |
| `paper-feed.view` / `paper-feed.feed` / `paper-feed.sound` | 開いていた画面、おすすめ／フォロー中、音のオン・オフ |
