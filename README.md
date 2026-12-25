# AndyNewJeans.github.io

Personal portfolio site built with **Vite + React 19 + TypeScript + WebGL2**, deployed to GitHub Pages at `https://andynewjeans.github.io`.

## Development

```bash
pnpm install
pnpm dev
```

## Local Verification & Release Gates

Use one command for linting, type checks, tests, privacy, the production build and size limits.

```bash
pnpm check
```

The checks run in this order.

1. `pnpm lint` — Oxlint (`--deny-warnings`, import-boundary rules across `src/` and `tests/`).
2. `pnpm typecheck` — `tsc -b` (strict app, unit and browser tests, build configuration and isolated vendor types).
3. `pnpm check:arch` — pinned `fallow architecture` verifying directed layer boundaries and zero import cycles.
4. `pnpm check:dead-code` — pinned `fallow dead-code` verifying zero unused files, exports, types, class members, or dependencies.
5. `pnpm test` — Vitest unit & component regression suite (`tests/unit/`).
6. `pnpm check:privacy` — `scripts/check-privacy.mjs` guarding public contact/privacy boundaries.
7. `pnpm build` — production Vite build emitting strict SHA-256 CSP headers in `dist/index.html` and `dist/404.html`.
8. `pnpm check:budget` — `scripts/check-bundle-budget.mjs` enforcing first-paint JS, CSS, single-chunk, and combined asset limits.

Run the Chromium Playwright E2E suite against the built `dist/` bundle.

```bash
pnpm test:e2e
```

## Where to make changes

| Change | Start here |
| --- | --- |
| Room order, labels, copy or charm positions | `src/domain/roomIds.ts` sets keyboard order, dock slots, next-project links and which charms to render. `rooms.ts` defines room metadata and positions. Shared text lives in `copy.ts` and toolkit items in `stack.ts`. |
| Layout, hit areas or dock placement | `src/engine/layout.ts` calculates each charm's size, home and travel bounds from the viewport. |
| Pickup, friction or swing | `src/engine/gestures.ts` handles the grip and drag threshold. `suspension.ts` controls the seal, ring and face. `src/styles/charms.css` draws the lift and tilt. |
| Room slides, focus or input | `src/features/world/useRoomTransition.ts` coordinates navigation and focus. `useBasinInput.ts` handles pointer capture, keyboard activation and previews. |
| Case studies | `src/features/rooms/case-study/tours.ts` pairs each project's content with its cover and story. The rail and screenshot viewer live in `rail/` and `tour/`. |
| Dialogs and gestures | `src/features/rooms/useRoomDialog.ts` owns dismissal and focus for the toolkit and all project tours. `stack/useToolkit.ts` handles previews. `case-study/tour/useTourCanvas.ts` handles swipes, zoom and panning. |
| Rain, text or glass | `src/graphics/pane/` contains droplet physics in `water.ts`, text layout in `basinTextTexture.ts` and the GLSL programs in `shaders/`. |
| Theme, language, history, clock or clipboard | `src/platform/` owns browser integrations. `src/adapters/liquid-glass/` wraps the glass controls. |

All three projects reuse their tour’s `images/icon.svg` for their pendants. Edit the other pendant SVGs in `scripts/charms/`. Run `pnpm render:charms` with Playwright Chromium installed. The basin, dock and room previews share the resulting WebP files in `public/charms/` through `RoomIcon`.

### Updating a project

Start in `src/features/rooms/case-study/`. Footnote lives in `agents/`, Daybook in `operations/` and Plotline in `plotline/`.

1. Put a public-safe capture in the project's `images/` folder. Set its source and original dimensions once in `tour.ts`. The cover, article and lightbox reuse those values.
2. Add the capture to `screens` with a unique ID, bilingual captions and alt text. `detail` is the zoom target in original image pixels. The first screen is always `overview`.
3. Spread `screenButton('overview')` on a story button to open that screen. Use `screenButton('overview', 'detail')` for a close-up. Each story accepts only IDs from its own project.
4. Keep `chapters` in article order and match each ID to its section's `data-sec`. The gallery order is independent. Run `pnpm check` and `pnpm test:e2e` to verify links, focus, layout and gestures.

## How the page runs

`App` connects routing and preferences to the controls, stage and notifications. `WorldStage` keeps one anchor per room. `RoomShell` mounts the contents on first visit and retains them across slides. Only the active room owns focus and scroll listeners. Language and copy controls work while their glass layers load.

Both fonts and their licenses live in `public/fonts/`. The basin preloads Plus Jakarta Sans. The browser fetches [JetBrains Mono](https://fontsource.org/fonts/jetbrains-mono) when About first displays the contact addresses. The Latin regular file comes from `@fontsource/jetbrains-mono` 5.3.1.

`useWorld` creates one simulation, DOM binding and scheduler for each mounted stage. A frame starts at the earliest phase that needs work.

1. **Physics** updates the camera, charm bodies and cup contacts in CSS pixels in `WorldSimulation`. The camera and charms share the spring in `spring.ts`.
2. **DOM** reads the bodies in `WorldDom.paint` and applies positions and hinge angles. React handles structural changes such as opening a room.
3. **WebGL** consumes the same cup contacts, converting to shader coordinates at upload. `PaneRenderer` manages context loss and presentation, `PaneMotion` advances animation and `PanePass` draws the layers. The canopy and its blur textures refresh at 20 Hz, on resize or when lighting changes.

A rain-only frame skips physics and DOM work. The scheduler sleeps once all phases settle and pauses while the document is hidden. For GPU allocations, register resources immediately with `createResources` so partial setup and normal disposal release them in reverse order.

The production build trims indentation and standalone line comments from pane shaders while preserving source line numbers. Use `//!` for credits that must stay in the bundle.

### Import boundaries

`.fallowrc.json` and `.oxlintrc.json` enforce the dependency rules. Domain data, simulation and graphics stay free of React. The simulation imports only domain code. Graphics can import domain code and types from the engine and platform. Features use the public adapters to access the pane and glass controls. Only the Liquid Glass adapter imports `@ui-sdk/*` or the [vendored kit](https://github.com/bilalgursen/liquid-glass) in `src/components/liquid-glass/`.

## CI & Deployment

- **Pull requests (`.github/workflows/ci.yml`):** Run `pnpm check` + Chromium `pnpm test:e2e` with read-only `contents: read` permissions and zero publish privileges.
- **Production release (`.github/workflows/deploy.yml`):** Runs on pushes to `main` and manual `workflow_dispatch`. Calls `.github/workflows/ci.yml` (`verify` job) to execute the full check suite and Chromium E2E against `./dist`, uploads that exact verified `dist/` artifact, and only then runs the `deploy` job (with `pages: write` and `id-token: write`) to publish the tested artifact to GitHub Pages without rebuilding.
