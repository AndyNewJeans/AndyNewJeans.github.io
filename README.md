# AndyNewJeans.github.io

Personal portfolio site built with **Vite + React + TypeScript**, automatically deployed to GitHub Pages at `https://andynewjeans.github.io`.

## Development

```bash
pnpm install
pnpm dev
```

## Checks & Build

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm preview
```

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`, which lints, typechecks, builds `dist/`, and publishes to GitHub Pages.
