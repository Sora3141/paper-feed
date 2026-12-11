# PAPER FEED

オーナー個人の試作（T.OF... のアプリではない。2026-12-11 に t-of から Sora3141 へ移した）。https://sora3141.github.io/paper-feed/

- ビルドなしの静的ページ。データは data/（tools/fetch.py と .github/workflows/daily.yml が毎朝作る）。
- localStorage のキーは `paper-feed.` で始める。SW のキャッシュ名は `paper-feed-` で始める（同じ github.io の別ページと混ざらないように）。
