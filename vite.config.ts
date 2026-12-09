import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** Deploy path. "/" for a root domain, "/kitchen-card/" for a sub-path. Set with KC_BASE. */
const base = process.env.KC_BASE ?? '/';

/** Preloads the two fonts used above the fold, using their hashed build names. */
function preloadFonts(): Plugin {
  return {
    name: 'kc-preload-fonts',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const wanted = ['nunito-latin-wght-normal'];
        const tags = Object.keys(ctx.bundle)
          .filter((f) => f.endsWith('.woff2') && wanted.some((w) => f.includes(w)))
          .map((f) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              href: base + f,
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
            },
            injectTo: 'head' as const,
          }));
        return { html, tags };
      },
    },
  };
}

/** A standalone 404 page with inline styles, for hosts that serve 404.html. */
function notFoundPage(): Plugin {
  return {
    name: 'kc-404',
    generateBundle() {
      const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Not found · Kitchen Card</title>
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<style>
body{margin:0;min-height:100vh;background:linear-gradient(180deg,#8fd6ff,#eefaff 60%,#d9f6c4);color:#0b2b45;font:600 1.125rem/1.5 'Segoe UI',system-ui,sans-serif;padding:3rem 1.25rem}
main{max-width:36rem}h1{font-size:2.25rem;line-height:1.15;margin:0 0 .75rem}
a{color:#0a5cbd;font-weight:800}a:focus-visible{outline:3px solid #0a5cbd;outline-offset:3px}
@media (prefers-color-scheme: dark){body{background:linear-gradient(180deg,#021426,#063b5e);color:#e6f6ff}a{color:#6ccfff}}
</style></head>
<body><main><h1>No page at this address</h1><p><a href="${base}#/">Go to Recipes</a></p></main></body></html>`;
      this.emitFile({ type: 'asset', fileName: '404.html', source: html });
    },
  };
}

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    target: ['es2022', 'safari16'],
    assetsInlineLimit: 0,
  },
  plugins: [
    preact(),
    preloadFonts(),
    notFoundPage(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'robots.txt', 'icons/*.png'],
      manifest: {
        id: base,
        name: 'Kitchen Card',
        short_name: 'Kitchen',
        description: 'Personal recipes, timers and cooking mode.',
        lang: 'en',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        theme_color: '#8fd6ff',
        background_color: '#c9efff',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,txt,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/404\.html$/],
        cleanupOutdatedCaches: true,
        clientsClaim: false,
        skipWaiting: false,
      },
    }),
  ],
});
