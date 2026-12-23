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
- `src/platform/` — Theme, language, history router, clock store, clipboard transport, and shared copy-action lifecycle (may import `domain`).
- `src/engine/` — Single layout policy, `WorldSimulation` physics/gesture ownership, and shared `FrameScheduler` (may import `domain`).
- `src/graphics/` — WebGL2 context/framebuffer primitives, frosted glass pane, foliage, and water renderer, and 3D creature sculptures (may runtime-import `domain`; type-only `engine` and `platform`).
- `src/adapters/` — Thin adapters isolating vendored Liquid Glass (`src/adapters/liquid-glass/`) and 3D creatures (`src/adapters/GlassCreature.tsx`) (only `src/adapters/liquid-glass/` may import `src/components/liquid-glass/` or `@ui-sdk/*`).
- `src/features/` — Chrome controls, world stage/interactions/lifecycle, rooms (`AboutRoom`, `StackRoom`, `CaseStudyRoom`), and specimens (may import `domain`, `platform`, `engine`; type-only `adapters`).
- `src/components/liquid-glass/` — Read-only vendored third-party Liquid Glass kit (do not edit directly).
- `src/styles/` — Modular CSS layered cleanly under `@layer theme, base, components, app, utilities;` (`src/styles/index.css`) so app styles stay above Tailwind Preflight.

## CI & Deployment

- **Pull requests (`.github/workflows/ci.yml`):** Run `pnpm check` + Chromium `pnpm test:e2e` with read-only `contents: read` permissions and zero publish privileges.
- **Production release (`.github/workflows/deploy.yml`):** Runs on pushes to `main` and manual `workflow_dispatch`. Calls `.github/workflows/ci.yml` (`verify` job) to execute the full check suite and Chromium E2E against `./dist`, uploads that exact verified `dist/` artifact, and only then runs the `deploy` job (with `pages: write` and `id-token: write`) to publish the tested artifact to GitHub Pages without rebuilding.
