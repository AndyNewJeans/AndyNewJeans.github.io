# AndyNewJeans.github.io

Personal portfolio site built with **Vite + React 19 + TypeScript + WebGL2**, deployed to GitHub Pages at `https://andynewjeans.github.io`.

## Development

```bash
pnpm install
pnpm dev
```

## Local Verification & Release Gates

Run the full static, unit, security, build, and bundle-budget gate locally:

```bash
pnpm check
```

`pnpm check` executes in order:
1. `pnpm lint` — Oxlint (`--deny-warnings`, import-boundary rules across `src/` and `tests/`).
2. `pnpm typecheck` — `tsc -b` (split strict `tsconfig.app.json` + isolated `tsconfig.vendor.json`).
3. `pnpm check:arch` — pinned `fallow architecture` verifying directed layer boundaries and zero import cycles.
4. `pnpm check:dead-code` — pinned `fallow dead-code` verifying zero unused files, exports, types, class members, or dependencies.
5. `pnpm test` — Vitest unit & component regression suite (`tests/unit/`).
6. `pnpm check:privacy` — `scripts/check-privacy.mjs` guarding public contact/privacy boundaries.
7. `pnpm build` — production Vite build emitting strict SHA-256 CSP headers in `dist/index.html` and `dist/404.html`.
8. `pnpm check:budget` — `scripts/check-bundle-budget.mjs` enforcing first-paint JS, CSS, single-chunk, and combined asset limits.

Run the Chromium Playwright E2E suite against the built `dist/` bundle:

```bash
pnpm test:e2e
```

## Module Ownership & Architecture Boundaries

Directed zone boundaries are enforced by `.fallowrc.json` and `.oxlintrc.json`:

- `src/domain/` — Canonical room registry, bilingual copy, stack categories, and pure domain types (no outward imports).
- `src/platform/` — Browser integration for theme, language, history, time and clipboard. `media.ts` provides media query snapshots and subscriptions. A null query suspends observation for an inactive room.
- `src/engine/` — `WorldSimulation` coordinates layout, input and frame output through one interface. `camera.ts` tracks the viewport target, `gestures.ts` owns the active pointer and release velocity, and `physics.ts` advances toy movement and collisions. `FrameScheduler` orders each frame.
- `src/graphics/` — WebGL2 context/framebuffer primitives, frosted glass pane, foliage, and water renderer, and 3D creature sculptures (may runtime-import `domain`; type-only `engine` and `platform`).
- `src/adapters/` — Thin adapters isolating vendored Liquid Glass (`src/adapters/liquid-glass/`) and 3D creatures (`src/adapters/GlassCreature.tsx`) (only `src/adapters/liquid-glass/` may import `src/components/liquid-glass/` or `@ui-sdk/*`).
- `src/features/` — Chrome controls, world stage/interactions/lifecycle, rooms (`AboutRoom`, `StackRoom`, `CaseStudyRoom`), and specimens (may import `domain`, `platform`, `engine`; type-only `adapters`).
- `src/components/liquid-glass/` — Read-only subset of the [Liquid Glass kit](https://github.com/bilalgursen/liquid-glass). When updating it, start from the adapters and include only the files their imports require, including lazy imports for the switch and notifications.
- `src/styles/` — Modular CSS layered cleanly under `@layer theme, base, components, app, utilities;` (`src/styles/index.css`) so app styles stay above Tailwind Preflight.

### Rendering and startup

- The home page positions five empty room anchors. Room contents mount on first visit and stay mounted for slides and return visits. The first room also activates its font stylesheet.
- Language and copy controls work before their decorative glass layers load. The production entry budget is 485 KiB raw and 165 KiB gzipped.
- A worker builds the creature meshes and transfers their buffers to the shared WebGL studio. Each still image stays visible until its canvas has a valid frame. Run `pnpm render:creatures` after changing the models.
- The pane reuses the forest and its blur textures between 20 Hz updates. Rain and interaction continue on every active frame. Resizing or changing the lighting refreshes the forest immediately.

### Interaction ownership

- `useRoomTransition` decides when a destination settles and receives focus. The camera callback and timeout both complete the same transition. `roomMotion.ts` sets the exit delay shared by navigation, the rail and scroll reveals.
- `StackRoom` gives the current interaction to the mouse, keyboard or modal. A single timer bridges gaps between cards. Keyboard focus and modal activation cancel it.
- `useCaseStudyRail` coordinates section jumps and draws the runner. `railGeometry.ts` measures and interpolates section positions. `observeRail.ts` manages listeners and pending frames while the room is active. Scroll frames read only `scrollTop` and reuse cached measurements.

## CI & Deployment

- **Pull requests (`.github/workflows/ci.yml`):** Run `pnpm check` + Chromium `pnpm test:e2e` with read-only `contents: read` permissions and zero publish privileges.
- **Production release (`.github/workflows/deploy.yml`):** Runs on pushes to `main` and manual `workflow_dispatch`. Calls `.github/workflows/ci.yml` (`verify` job) to execute the full check suite and Chromium E2E against `./dist`, uploads that exact verified `dist/` artifact, and only then runs the `deploy` job (with `pages: write` and `id-token: write`) to publish the tested artifact to GitHub Pages without rebuilding.
