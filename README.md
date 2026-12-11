# PAPER FEED — 分野がつぶやく論文SNS

分野のアカウントが毎朝、新しい論文を要約して投稿する。すき間時間で高度な雑学を。

## 🔗 リンク

- 遊ぶ: https://t-of.github.io/paper-feed/
- 制作: [T.OF...](https://t-of.github.io/)

## 遊び方

- 分野がアカウントになっていて、毎朝その分野の新しい論文を「投稿」する（例: @math.CO 組合せ論、@cs.CG 計算幾何、@jaist JAIST新着）。
- 「分野」タブでフォローすると、「フォロー中」にその分野の投稿だけが流れる。「すべて」は全分野。
- 投稿は「一行の問い＋短い要約」。自由に使ってよい許諾の論文だけ図1が付く。「論文を読む」で本文へ。
- ♡ おもしろい、☆ あとで読む（「あとで読む」タブにたまる）。フォロー・♡・☆ はこの端末にだけ保存する。
- タイムラインの最後は「今日の投稿はここまで」。無限には流れない。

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

## データ

端末の外には何も保存しない。localStorage（キーは `paper-feed.` で始まる）:

| キー | 中身 |
|---|---|
| `paper-feed.follows` | フォローしている分野の handle の配列 |
| `paper-feed.liked` | ♡ を付けた投稿の id の配列 |
| `paper-feed.saved` | ☆ を付けた投稿（id → 投稿そのもの。データが入れ替わっても残すため） |
| `paper-feed.tab` / `paper-feed.sound` | 開いていたタブ、音のオン・オフ |
