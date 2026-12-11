# 毎朝の仕事（成果物版 PAPER FEED）

成果物: https://claude.ai/artifact/WkpYiJaA1Yj3tQQqDcX8BM（slug f0f74e13-4df7-481f-9f38-7a542dbfa634）

1. `cd ~/GitHub/paper-feed && python3 feed/ingest.py collect`（数分。arXiv は 3 秒に 1 回なので待つ）
2. `feed/SUMMARIZE.md` の手順で、`feed/work/candidates.json` の全件に score・q・summary を足す（Sonnet のサブエージェントに任せてよい）
3. `python3 feed/ingest.py build`
4. list_files で今のファイルを見てから、publish_files（patch）で次を送る: `data/index.json`、今日の `data/days/<日付>.json`、今日増えた `img/` の画像。古い日のファイルは送り直さない（残る）。画面（`index.html`・`assets/app.js`・`assets/app.css`・`favicon.svg`）は毎朝は送らない
5. `git add -A && git commit -m "毎朝の論文 <日付>" && git push`
6. 何件入ったか（入り口ごと、要約の数、失敗した入り口）を 3 行で報告する

入り口が落ちても（Europe PMC の 503、Semantic Scholar の 429 など）止めずに続ける。候補が 0 件なら 3 以降をしない。

## 画面（React）を直したとき
画面のソースは `web/`（Vite + React）。`artifact/index.html` と `artifact/assets/` はビルドの出力なので直接直さない。
1. `cd ~/GitHub/paper-feed/web && npm install && npm run build`（出力は `artifact/`。`data/`・`img/` は消さない）
2. 手元のサーバー `paper-feed-artifact`（ポート 8791）でスマホ幅を確かめる
3. publish_files（patch）で `index.html`・`assets/app.js`・`assets/app.css`・`favicon.svg` の 4 つだけ送る
