# Guidance for coding agents

Chrome MV3 extension that offers a virtual camera to every site the user allows to use a camera. Read [ARCHITECTURE.md](ARCHITECTURE.md) before changing media, permissions or messaging.

## Commands

Use npm and npx. Do not use pnpm or yarn.

- `npm run lint`, `npm run typecheck`, `npm test`: fast, run after every change.
- `npm run test:e2e`: real browser, about half a minute. Required for changes to media, permissions, messaging or interface.
- `npm run test:performance`: opens windows. Run when the pipeline or transport changes.

## Rules that must hold

- The physical webcam never opens unless the user chose it. Requests that name the virtual camera are never forwarded to the browser.
- Stopping never ends the page's track.
- A webcam or capture is released as soon as nothing needs its picture.
- Every `VideoFrame` and `ImageBitmap` is closed exactly once, by whoever owns it.
- The page is untrusted: the engine validates its messages with Zod, and `page-bridge.ts` enforces camera permission, never only `page-camera.ts`.
- The scripts run in every page: keep them small, and reveal nothing to a site without camera permission.
- No external requests, telemetry, remote code or new permission without the user's decision.
- `src/pipeline` imports neither `chrome.*` nor `src/ui`.

## Conventions

- Interface text and documentation in Brazilian Portuguese. Code, comments and commits in English.
- Conventional Commits with exactly two body paragraphs: why, then what. No attribution trailers.
- Do not push, publish or open pull requests unless asked.
- Interface changes follow the tokens in `src/ui/theme.css`. Red is reserved for "a site is using the camera".
