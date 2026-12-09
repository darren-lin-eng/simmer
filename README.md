# Kitchen Card

A personal recipe archive, multi-timer board and hands-free cooking mode, built as an offline Progressive Web App for an iPhone Home Screen. All data stays on the phone in IndexedDB. There are no accounts, servers, analytics or network calls after the first load.

## Setup (Windows, macOS or Linux)

Requires Node 24 LTS or newer.

```
npm install
npm run test:e2e:install   # downloads Playwright's Chromium and WebKit into node_modules
npm run dev                # http://localhost:5173
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server. The service worker is off in dev. |
| `npm run build` | Production build into `dist/`, including the service worker and `404.html`. |
| `npm run preview` | Serves `dist/` on http://localhost:4173. |
| `npm run typecheck` | TypeScript, strict. |
| `npm run lint` | ESLint and a Prettier check. `npm run format` fixes formatting. |
| `npm test` | Vitest unit tests (logic and storage, with fake-indexeddb and an injected clock). |
| `npm run test:e2e` | Builds, then runs Playwright in Chromium and WebKit at 390×844 and Chromium at 768×1024, with axe. Fails on any console error. |
| `npm run test:e2e:install` | Installs the Playwright browsers inside `node_modules` (nothing global). |
| `npm run icons` | Regenerates the app icon and favicon PNGs from SVG in `scripts/make-icons.mjs`. |
| `npm run lighthouse` | With `npm run preview` running, runs Lighthouse (mobile) using Playwright's Chromium. Reports go to `.lighthouse/`. |

Deploy path: the build uses `/` by default. For a sub-path, set `KC_BASE`, for example `KC_BASE=/kitchen-card/` (see DEPLOY.md).

## Structure

```
src/
  lib/       pure logic: fractions, units, scaling, search, timer engine, schema + migration,
             backup, log grouping, editor model, date formatting, image downscaling
  storage/   db.ts, the only module that touches IndexedDB (errors become human messages)
  state/     store.ts, app state and every action (writes to storage before memory)
  ui/        shell, router, docked timer strip, alarm sound, wake lock, dialog, icons
  routes/    one file per screen
  styles/    tokens.css (the Aero palette), fonts, base, screens, aero.css (glass, gloss, bubbles), print
  data/      the three sample recipes
scripts/     icon generation, Playwright browser install, Lighthouse
tests/unit   Vitest
tests/e2e    Playwright specs and the axe checks
```

## Dependencies

Runtime:

- `preact`: 4 KB component rendering, the smallest mature option.
- `idb`: a thin promise wrapper over IndexedDB, so storage code reads plainly.

Build and test only:

- `vite`, `@preact/preset-vite`: bundling and the dev server.
- `vite-plugin-pwa` (+ `workbox-window`): generates the precaching service worker and the update prompt.
- `@fontsource-variable/nunito`: the self-hosted rounded sans used everywhere, so there is no runtime font request.
- `typescript`, `eslint`, `@eslint/js`, `typescript-eslint`, `prettier`: types and code quality.
- `vitest`, `fake-indexeddb`: unit tests, including the storage module.
- `@playwright/test`, `@axe-core/playwright`: end-to-end tests in WebKit and Chromium, plus accessibility checks.
- `sharp`: rasterizes the SVG app icon to PNG.
- `lighthouse`: performance and accessibility audit.
- `@types/node`: types for config files and scripts.

## Testing notes

- **HTTPS is required for the parts that matter on a phone.** Service workers, Screen Wake Lock and storage persistence only work in a secure context. Opening `http://192.168.x.x:5173` from the phone shows the app, but none of those features run. Test on the phone with a deployed preview URL (DEPLOY.md).
- Playwright's WebKit on Windows is not iOS Safari. Things that depend on iOS itself (install flow, alarm sound, wake lock, storage eviction, HEIC photos) are listed in the final report under "needs checking on my phone".
- The offline test and the installability check run in Chromium only. Playwright's WebKit build on Windows does not run service workers reliably.
- Fallback font metrics (`size-adjust` and the overrides in `src/styles/fonts.css`) were measured with canvas `measureText` against the real faces, so text does not shift when the fonts load.
