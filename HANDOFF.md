# 引き継ぎメモ（2026-12-11）

## これは何か
PAPER FEED: 分野がアカウントになって論文を「投稿」する SNS 風の読みもの。オーナー個人の試作（T.OF... のアプリではない）。
今はオーナー一人で使い、あとで JAIST の友人数人を招く予定。

- 本体は Claude の成果物: https://claude.ai/artifact/WkpYiJaA1Yj3tQQqDcX8BM（slug `f0f74e13-4df7-481f-9f38-7a542dbfa634`、公開範囲は owner のみ）
- ページ: `artifact/index.html`（素の JS、1 ファイル）。データ: `artifact/data/index.json`（アカウント一覧と日の一覧）、`artifact/data/days/<日付>.json`、図は `artifact/img/`
- 宣言済みの機能: `db`（`summaries` は誰でも読めて Contributor 以上が書く。本人の記録は `data/users/<id>/prefs`）、`user`（scopes: profile）、`sample`（見る人の Claude で要約する）
- 成果物の制約: 外のサイトへの fetch と外の画像は使えない。スクリプトは cdnjs・unpkg・jsdelivr などからだけ。自分のファイルは相対パスで読める。Service Worker・Web Share・window.open は使えない
- 取り込み: `feed/ingest.py collect` → Claude が `feed/SUMMARIZE.md` の手順で採点・要約 → `feed/ingest.py build` → publish_files（patch）。手順は `feed/DAILY.md`
- 毎朝 7 時の予定の仕事 `paper-feed-daily`（`~/.claude/scheduled-tasks/paper-feed-daily/SKILL.md`）が上をやる
- 成果物の今の版: 1796967040-7abb（2026-12-11、今日の 101 件）
- 論文は幅広く: arXiv 11 大分類 ×2、OpenAlex 16 分野 ×3、JAIST 5、Europe PMC 6（いま 503 で止まっている）、J-STAGE。旧「自分の研究の近く」の 4 アカウントは group `past`（新しくは取らない）
- 古い GitHub Pages 版（`index.html`・`main.js`・`data/` と GitHub Actions、https://sora3141.github.io/paper-feed/ ）は別物で、まだ毎朝動いている。止めるかはオーナー次第

## オーナーの決めたこと
- タイムラインは要約済みで面白さ 2 点以上だけ。並びは点の高い順に、同じ分野が続かないよう混ぜ、JAIST は 6 件に 1 件ほど
- 「別の世界」タブ = フォローしていない分野だけ
- 表示はライト（既定）とダークを「自分」の設定で選べる（`html[data-mode]`、prefs.mode）
- 見た目は SNS の定番の作り（下のタブ、ストーリー、二回押しでいいね、プロフィール）。特定の SNS のロゴ・色は真似ない

## 次にやること（オーナーの依頼）
**フロントを React で作り直す**（2026-12-11 オーナー「フロントにフレームワークのreactを使用して」）。
- 今の `artifact/index.html` の機能・見た目をそのまま React に移す（ホーム／さがす／保存／自分、ストーリー、プロフィール、要約ボタン、ライト・ダーク、db と user と sample の使い方）
- やり方の案: リポジトリに Vite + React のプロジェクト（例 `web/`）を作り、ビルド結果を `artifact/` に出して publish_files で送る（成果物は自分のファイルを読めるので、React を同梱してよい）。`data/` と `img/` は今の場所のまま
- 確かめ方: `artifact/` を手元のサーバー（`.claude/launch.json` の `paper-feed-artifact`、ポート 8791）で開いてスマホ幅で確認。ブラウザ枠は claude.ai にサインインしていないので、成果物そのものはオーナーに見てもらう
- 送ったら `feed/DAILY.md` の手順（publish_files で送るファイル）を React 版に合わせて直す。予定の仕事の手順と食い違わないこと
- 宣言（declare_capabilities）は変えなくてよいはず。変えるなら「先に宣言、あとでコード」の順
