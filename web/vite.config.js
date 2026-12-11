import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// ビルド結果は ../artifact に出す（data/ と img/ は消さない）。
// 成果物の枠は出どころの無い sandbox なので、module ではなく普通の script（iife）で読む。
// 名前は固定にして、毎回同じファイルを送り直すだけにする。
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'classic-script',
      // CSS は JS に入れず assets/app.css として head で読む（読み込み中の文字にも効くように）
      generateBundle() { this.emitFile({ type: 'asset', fileName: 'assets/app.css', source: readFileSync('src/style.css', 'utf8') }); },
      transformIndexHtml: {
        order: 'post',
        handler: (html) => html
          .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>\s*/, '')
          .replace('</body>', '<script defer src="./assets/app.js"></script>\n</body>')
          .replace(/ crossorigin/g, '')
          .replace('</head>', '<link rel="stylesheet" href="./assets/app.css">\n</head>'),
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
