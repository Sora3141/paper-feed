# 引き継ぎメモ（2026-12-11）

## これは何か
PAPER FEED: 分野がアカウントになって論文を「投稿」する SNS 風の読みもの。オーナー個人の試作（T.OF... のアプリではない）。
今はオーナー一人で使い、あとで JAIST の友人数人を招く予定。

- 本体は Claude の成果物: https://claude.ai/artifact/WkpYiJaA1Yj3tQQqDcX8BM（slug `f0f74e13-4df7-481f-9f38-7a542dbfa634`、公開範囲は owner のみ）
- ページ: ソースは `web/`（Vite + React 19）。`npm run build` で `artifact/index.html`・`artifact/assets/app.js`・`app.css` に出す（名前は固定、普通の script で読む）。データ: `artifact/data/index.json`（アカウント一覧と日の一覧）、`artifact/data/days/<日付>.json`、図は `artifact/img/`
- 宣言済みの機能: `db`（`summaries` は誰でも読めて Contributor 以上が書く。本人の記録は `data/users/<id>/prefs`）、`user`（scopes: profile）、`sample`（見る人の Claude で要約する）
- 成果物の制約: 外のサイトへの fetch と外の画像は使えない。スクリプトは cdnjs・unpkg・jsdelivr などからだけ。自分のファイルは相対パスで読める。Service Worker・Web Share・window.open は使えない
- 取り込み: `feed/ingest.py collect` → Claude が `feed/SUMMARIZE.md` の手順で採点・要約 → `feed/ingest.py build` → publish_files（patch）。手順は `feed/DAILY.md`
- 毎朝 7 時の予定の仕事 `paper-feed-daily`（`~/.claude/scheduled-tasks/paper-feed-daily/SKILL.md`）が上をやる
- 成果物の今の版: 1796975622-97aa（2026-12-11、ロゴを入れた）
- 論文は幅広く: arXiv 11 大分類 ×2、OpenAlex 16 分野 ×3、JAIST 5、Europe PMC 6（いま 503 で止まっている）、J-STAGE。旧「自分の研究の近く」の 4 アカウントは group `past`（新しくは取らない。画面にも出さない）
- 古い GitHub Pages 版（`index.html`・`main.js`・`data/` と GitHub Actions、https://sora3141.github.io/paper-feed/ ）は別物で、まだ毎朝動いている。止めるかはオーナー次第

## オーナーの決めたこと
- タイムラインは要約済みで面白さ 2 点以上だけ。並びは点の高い順に、同じ分野が続かないよう混ぜ、JAIST は 6 件に 1 件ほど
- 「別の世界」タブ = フォローしていない分野だけ
- 表示はライト（既定）・ダーク・端末に合わせるを「自分」の設定で選べる（`html[data-mode]`、prefs.mode は light / dark / auto）
- 見た目は SNS の定番の作り。2026-12-11 オーナー「有名SNSパクってもいい」→ 投稿は Threads（名前の行の下に全幅の本文）、ストーリーは Instagram、タブは X に寄せた。ロゴやブランド名はまねない

## 済んだこと
- 2026-12-11 フロントを React に作り直した（オーナー「フロントにフレームワークのreactを使用して」）。機能・見た目・db/user/sample の使い方・localStorage のキーは前と同じ。手元でスマホ幅の表示と操作（二回押しいいね、ストーリー、プロフィール、フォロー、さがす、保存、ダーク）を確かめた。claude.ai 上の成果物での確認（db・user・sample がつながるか）はまだオーナーに見てもらっていない
- 2026-12-11 フォントと見た目・使い勝手を見直した。英数字は Inter（Google Fonts）、日本語はヒラギノ（無ければ Noto Sans JP）、見出しは詰め組み。投稿に論文カードと「AI要約」の印、保存タブに「保存／いいね」、初回の分野選び（prefs.onboarded）、下まで来たら前の日を自動で読む、タブごとの位置の記憶、ストーリーの左右タップ・払う操作、プロフィール中も下のタブを出す。下のタブはアイコンだけ。`app.js` と `app.css` は読み込む URL に中身のハッシュ（?v=）を付けて、古いキャッシュを読まないようにした

- 2026-12-11 `fold`（折る・並べる）に折り紙と関係ない論文が 5 件入っていた。最初の取り込みの検索語（`abs:unfolding`・`abs:tiling` など意味の広い英単語）のせい。今は `fold` は group `past` で新しく取らないので再発しない。12-11 の 5 件は arXiv の主分類で本来のアカウント（ax-cond・ax-stat・ax-cs）へ移した。もし `fold` をまた取るなら、ことば検索でなく `cat:cs.CG` と語の AND にするなど絞ること
- 2026-12-11 ロゴ・アイコン: 名前は PAPER FEED のまま。オーナーが Gemini で作った 6 案から 01（青緑の紙が折れながら下へ流れる形）に決めた（`brand/concept-01.png`）。T.OF... のデザイン（黄のしるし・濃紺）は入れない（オーナー「tofのデザイン入れようとしなくていい」）。アプリの色は 01 から拾った 濃 #0e4d52・中 #249b95・明 #30d4bc・文字 #0e3b3e に塗り替えた
- 2026-12-11 Gemini の仕上げ（`brand/icon-light.jpg`・`icon-dark.jpg`・`icon-mono.jpg`）を SVG になぞった: `brand/mark.svg`（記号だけ）・`mark-dark.svg`・`icon.svg`（白地の正方形）・`icon-dark.svg`。元の絵と重ねて差がほぼ無いのを確かめた。画面では `web/src/Mark.jsx`（色は CSS の --b1〜--b3）を上のロゴと初回の分野選びに使い、`favicon.svg` はビルドで `brand/mark.svg` から出す。画面を送るときは `favicon.svg` も送る
- 古い GitHub Pages 版には T.OF... の名残（`webapp-kit/`、`icons/`、`main.js`・`sw.js`・`tools/fetch.py` の名前や注意書き）がある。消すかはオーナー次第

## 再開の手順（2026-12-11 夕方、会話が長くなったので新しいセッションへ）
- いま途中の作業は無い。成果物・GitHub とも最新（成果物 1796976558-0b87、main は push 済み）
- 2026-12-11 夜: Gemini の分野アイコン 30 個（`brand/field-icons-sheet.jpg`）を切り出して `artifact/av/<handle>.webp` に置き、アバターと分野のタイルに出した（以前の分野 past は一字のまま）。分野の色（`feed/accounts.json` の color）もアイコンの背景色に合わせた。共有用サムネイルは `brand/thumb-source.jpg` → `artifact/thumb.png`（`web/index.html` に artifact-thumbnail）。成果物は 1796976558-0b87
- 次に頼める絵: `brand/GEMINI.md` の 3（プロフィールの帯）と 4（空のときの絵）。アイコンを差し替えるときは同じ並びのシートを `brand/field-icons-sheet.jpg` に置き、切り出しをやり直す（6×5、中心 x=225+310i、y=225/488/750/1013/1278、半径 97、176px の丸）
- オーナーにまだ見てもらっていないこと: claude.ai 上の成果物での動き（初回の分野選び、別の端末でフォローが残るか＝db、「Claudeで要約して投稿」＝sample）
- 画面を直したら: `cd web && npm run build` → 手元のサーバー `paper-feed-artifact`（8791）でスマホ幅を確認 → publish_files で `index.html`・`assets/app.js`・`assets/app.css`・`favicon.svg` → commit・push（`feed/DAILY.md` の下の節）
- 返答は日本語のタメ口（オーナーの決まり）

