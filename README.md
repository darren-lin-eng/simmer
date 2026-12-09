# Simmer

A personal recipe archive, multi-timer board and hands-free cooking mode for iPhone. Recipes, the cooking log and photos stay on the phone. There is no account, no server and no analytics.

Simmer ships two ways from the same code:

- **Native iPhone app (main).** The web app inside a Capacitor shell, built for free on a GitHub-hosted Mac and installed from Windows with Sideloadly or AltStore. Timers ring on a locked phone through local notifications. See [INSTALL.md](INSTALL.md).
- **Web app (fallback).** The same build works in any browser and can be added to the Home Screen. Without native notifications, a locked phone only rings through the optional iPhone Clock hand-off (Settings, iPhone Clock).

## Develop on Windows

Requires Node 24 LTS or newer.

```
npm install
npm run test:e2e:install   # Playwright's Chromium and WebKit, inside node_modules
npm run dev                # http://localhost:5173
```

Everything except the native-only parts (notifications, keep-awake, the share sheet) runs and is tested in the browser. Those parts switch on only inside the installed app.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server. |
| `npm run build` | Production web build into `dist/` (also what the iPhone app packages). |
| `npm run preview` | Serves `dist/` on http://localhost:4173. |
| `npm run typecheck` | TypeScript, strict. |
| `npm run lint` | ESLint and a Prettier check. `npm run format` fixes formatting. |
| `npm test` | Vitest unit tests: logic, storage, notification planning, alarm sound, settings. |
| `npm run test:e2e` | Builds, then runs Playwright in Chromium and WebKit at 390×844 and Chromium at 768×1024, with axe. Fails on any console error. |
| `npm run test:e2e:install` | Installs the Playwright browsers inside `node_modules`. |
| `npm run icons` | Redraws the app icon, favicon, iPhone app icon and launch screen from code. |
| `npm run lighthouse` | With `npm run preview` running, runs Lighthouse (mobile). Reports go to `.lighthouse/`. |

## How the iPhone build works

1. Push to `main` on GitHub.
2. The **iPhone build** workflow (`.github/workflows/ios.yml`) starts a GitHub-hosted Mac, builds the web app, runs `npx cap sync ios`, compiles the Xcode project without signing and uploads **Simmer.ipa** to the run.
3. Download the `.ipa` from the run's page and install it with Sideloadly or AltStore, which sign it with your free Apple ID. Details in [INSTALL.md](INSTALL.md).

The **Checks** workflow (`.github/workflows/ci.yml`) runs lint, types, unit tests and the browser tests on every push.

The `ios/` folder is the Capacitor Xcode project. It is committed; the web files copied into it and the Swift package links are recreated on the build Mac. On Windows, `npx cap sync ios` cannot create those links (Windows needs Developer Mode for symlinks), which is expected.

## Structure

```
src/
  lib/       pure logic: fractions, units, scaling, search, timer engine, schema + migration,
             backup, log grouping, editor model, settings, timer-notification planning,
             alarm sound (WAV), iPhone Clock hand-off, image downscaling
  storage/   db.ts, the only module that touches IndexedDB
  state/     store.ts, app state and every action
  native/    the installed app only: notifications, share-sheet export, platform check
  ui/        shell, router, timer strip, alarm, wake lock, dialog, icons, Clock hand-off
  routes/    one file per screen
  styles/    tokens, fonts, base, screens, aero (the visual layer), print
ios/         Capacitor Xcode project (Simmer)
scripts/     icons, Playwright install, Lighthouse
tests/       unit (Vitest) and e2e (Playwright + axe)
```

## Timers and notifications

- Timers store an absolute end time and survive reloads, app switches and the app being closed.
- In the installed app, every change to the timer board reschedules exactly the running timers as local notifications. Pausing, adding time or deleting a timer cancels or moves its notification; dismissing a finished timer clears its alert. Tapping a notification opens Timers.
- The notification sound is a generated alarm of up to 30 seconds, written once to the app's `Library/Sounds` folder. If that fails, iOS uses its default sound.
- Local notifications need no server and work with a free Apple ID. With the ring switch on silent or a Focus on, iOS may keep them quiet.

## Dependencies

Runtime:

- `preact`: small component rendering.
- `idb`: a thin promise wrapper over IndexedDB.
- `@capacitor/core`, `@capacitor/ios`: the native iPhone shell.
- `@capacitor/local-notifications`: timer alerts on a locked phone.
- `@capacitor/filesystem`, `@capacitor/share`: backup export through the iOS share sheet, and the alarm sound file.
- `@capacitor-community/keep-awake`: keeps the screen on in cooking mode.

Build and test only:

- `vite`, `@preact/preset-vite`, `@capacitor/cli`: bundling, dev server, native project sync.
- `vite-plugin-pwa` (+ `workbox-window`): service worker for the web version.
- `@fontsource-variable/nunito`: the self-hosted font.
- `typescript`, `eslint`, `@eslint/js`, `typescript-eslint`, `prettier`: types and code quality.
- `vitest`, `fake-indexeddb`: unit tests.
- `@playwright/test`, `@axe-core/playwright`: browser tests and accessibility checks.
- `sharp`: icon and launch-screen rendering.
- `lighthouse`: performance and accessibility audit.
- `@types/node`: types for config files and scripts.

## Testing notes

- Nothing native can be run on Windows: there is no iOS simulator. Native behaviour is checked on the phone (INSTALL.md lists what to check).
- Browser tests run as an iPhone user agent for the Clock hand-off; the notification logic is unit-tested.
- The offline and installability checks run in Chromium only.
- The web version needs HTTPS for its service worker and wake lock; the native app does not.
