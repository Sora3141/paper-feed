# Gemini に頼む絵（PAPER FEED）

ロゴは 01（青緑の紙が折れながら流れる形）に決定済み（`mark.svg` ほか）。色は 濃 #0e4d45・中 #0f837a・明 #23cfb7、文字 #0e3b3e。
T.OF... のデザイン（黄・濃紺）は使わない。できた絵は `brand/` に置き、Claude が SVG や画面に組み込む。

頼まないもの: 論文の図の代わりの絵（中身と違う絵が論文の図に見えてしまう）、実在の SNS に似せたもの。

## 1. 分野アカウントのアイコン（済 2026-12-11 → `field-icons-sheet.jpg`）
今は色の丸に漢字一字（数・情・物…）。30 アカウント: JAIST新着 数学 情報科学 物理学 天文学 物性物理 量子 数理生物学 金融工学 統計学 電気と信号 非線形とカオス 農学と生き物 人文学 生化学と遺伝 経営 化学 地球と惑星 経済学 エネルギー 環境 免疫と微生物 医学 脳と神経 物理と天文 心理学 社会科学 獣医学 生命科学の新着 日本の学会誌

```
Design a set of 30 round avatar icons for academic fields, for a research-paper feed app whose logo is a teal sheet of paper folding and flowing downward (flat vector, three tones of teal: #0e4d45, #0f837a, #23cfb7).
Each icon: one simple flat symbol for the field, centered in a circle, readable at 40x40 pixels, no text or letters, no gradients, consistent line weight and corner rounding across the whole set. Give each field its own background color, but keep all colors in one harmonious palette.
Fields, in this order, in a 6 x 5 grid with a small number under each: 1 JAIST university news, 2 mathematics, 3 computer science, 4 physics, 5 astronomy, 6 condensed matter, 7 quantum, 8 mathematical biology, 9 quantitative finance, 10 statistics, 11 electrical engineering and signals, 12 nonlinear dynamics and chaos, 13 agriculture and life, 14 humanities, 15 biochemistry and genetics, 16 business, 17 chemistry, 18 earth and planetary science, 19 economics, 20 energy, 21 environment, 22 immunology and microbiology, 23 medicine, 24 neuroscience, 25 physics and astronomy, 26 psychology, 27 social science, 28 veterinary science, 29 life science news, 30 Japanese academic journals.
Plain white background around the grid. Do not use any existing brand's icons.
```
大きすぎて崩れるときは 10 個ずつ 3 回に分ける。

## 2. 共有したときの見出し画像（サムネイル）（済 2026-12-11 → `thumb-source.jpg`）
リンクを友人に送ったときに出る絵。1200×630。成果物は `<link rel="artifact-thumbnail">` で付けられる。

```
Create a 1200x630 preview image for a mobile app called "PAPER FEED", which shows research papers as a social media feed of one-line questions and short summaries.
Left half: the logo symbol, a teal sheet of paper that folds and flows downward in two steps (flat vector, tones #0e4d45, #0f837a, #23cfb7), large.
Right half: a simplified phone screen showing three feed cards, each with a small round colored avatar, a bold one-line question placeholder bar and two thinner summary bars. No readable text except the wordmark "PAPER FEED" in a clean bold sans-serif, color #0e3b3e.
Background white with a very light teal tint. Flat, clean, generous margins. Do not imitate any existing social media app.
```

## 3. プロフィールの上の帯（分野ごと）
今は分野の色一色。1 で決めたアイコンに合わせて、分野ごとに横長の模様（1200×300、文字なし）。30 枚になるので 1 の後で。

## 4. 空のときの小さな絵
「まだ何もフォローしていない」「保存が空」「ここまで（明日の朝に届く）」の 3 つ。ロゴと同じ平らな青緑で、240×240、文字なし。
