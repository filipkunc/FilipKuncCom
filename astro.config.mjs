import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import { remarkAnnotatedCode } from './src/lib/remark-annotated-code.mjs';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import fs from 'node:fs';
import path from 'node:path';

// Dev-only middleware: rewrite `/foo` to `/foo/index.html` when
// `public/foo/index.html` exists. Mirrors what src/server/index.ts does
// in production, so /meshmaker, /space-warrior etc. resolve in `astro dev`
// without needing the explicit `.html` suffix.
const publicDirIndex = {
  name: 'public-dir-index',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = req.url ?? '/';
      const [pathOnly, query] = url.split('?', 2);
      if (pathOnly === '/nelinka') {
        res.writeHead(302, { Location: '/nelinka/index.html' + (query ? '?' + query : '') });
        res.end();
        return;
      }
      if (pathOnly !== '/' && !path.extname(pathOnly) && !pathOnly.endsWith('/')) {
        const candidate = path.join(process.cwd(), 'public', pathOnly, 'index.html');
        if (fs.existsSync(candidate)) {
          req.url = pathOnly + '/index.html' + (query ? '?' + query : '');
        }
      }
      next();
    });
  },
};

export default defineConfig({
  site: 'https://filipkunc.com',
  output: 'static',
  trailingSlash: 'never',
  build: {
    format: 'directory',
  },
  vite: {
    plugins: [publicDirIndex],
    server: {
      watch: {
        // cargo-xwin's Windows SDK contains symlinks back to parent directories.
        ignored: /[\\/]scripts[\\/]oxc-cross[\\/](out|target|stage)([\\/]|$)/,
      },
    },
    // Monaco's language services ship as ES module workers.
    worker: { format: 'es' },
  },
  image: {
    // 'constrained' = image fills its container up to its intrinsic width,
    // emits <img srcset sizes> so the browser picks the right resolution
    // (including 2x for high-DPI screens). Applies to Markdown ![]() too.
    layout: 'constrained',
  },
  // MDX inherits these plugins, including KaTeX for inline and block math.
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath, remarkAnnotatedCode],
      rehypePlugins: [rehypeKatex],
    }),
    // Dual syntax-highlight themes. Shiki bakes the dark palette inline (the
    // site is dark-first, so this keeps the existing look with no regression)
    // and exposes the light palette as --shiki-light* custom properties. CSS in
    // Layout.astro swaps to those when the light theme is active.
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: 'dark',
    },
  },
  integrations: [
    react(),
    mdx(),
    sitemap({
      // Skip embedded apps' own routes — they're not site content.
      filter: (page) =>
        !page.includes('/meshmaker/') &&
        !page.includes('/space-warrior/') &&
        !page.includes('/gentis/'),
    }),
  ],
});
