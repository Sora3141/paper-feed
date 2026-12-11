import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const h8 = (t) => createHash('sha256').update(t).digest('hex').slice(0, 8);

// ビルド結果は ../artifact に出す（data/ と img/ は消さない）。
// 成果物の枠は出どころの無い sandbox なので、module ではなく普通の script（iife）で読む。
// 名前は固定にして、毎回同じファイルを送り直すだけにする。
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'classic-script',
      // CSS は JS に入れず assets/app.css として head で読む（読み込み中の文字にも効くように）
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'assets/app.css', source: readFileSync('src/style.css', 'utf8') });
        this.emitFile({ type: 'asset', fileName: 'favicon.svg', source: readFileSync('../brand/mark.svg', 'utf8') }); // ロゴの記号
      },
      transformIndexHtml: {
        order: 'post',
        // ファイル名は固定のまま、中身のハッシュを ?v= に付けて古いキャッシュを読まないようにする
        handler: (html, ctx) => {
          const js = ctx.bundle && ctx.bundle['assets/app.js'];
          const v = h8(js ? js.code : String(Date.now())), c = h8(readFileSync('src/style.css', 'utf8'));
          return html
            .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>\s*/, '')
            .replace('</body>', `<script defer src="./assets/app.js?v=${v}"></script>\n</body>`)
            .replace('</head>', `<link rel="stylesheet" href="./assets/app.css?v=${c}">\n</head>`);
        },
      },
    },
  ],
  base: './',
  publicDir: false,
  build: {
    outDir: '../artifact',
    emptyOutDir: false,
    modulePreload: false,
    rollupOptions: {
      output: { format: 'iife', entryFileNames: 'assets/app.js', assetFileNames: 'assets/app[extname]' },
    },
  },
});
