# Agent Guidelines

Package-specific rules for `@miorin/dsh-activity-bus`, supplementing the enclosing workspace `AGENTS.md`,
`AGENTS.local.md`, and `packages/AGENTS.md`.

## Scope

- `@miorin/dsh-activity-bus` is a zero-runtime-dependency `L0-shared` contract and consumer connection bridge
  for DSH client plugins communicating over the `sidebarActivityHub` v1 service.
  Keep it within the scope and invariants recorded in [DESIGN.md](DESIGN.md).
- Do not embed primary hub UI, persistence, or aggregation controllers in this package;
  those stay in `@miorin/dsh-activity-hub` and individual producer or presentation plugins.

## Project documentation

- `README.md` is for consumers and prefers English; `README.zh.md` is its Chinese version.
- [DESIGN.md](DESIGN.md) is the product design entry point in Chinese.
- `CHANGELOG.md` records changes for each release.

## Implementation

- Keep `dependencies` empty, keep `react` strictly optional in `peerDependencies` (`import type` only),
  and keep `types: []` in `tsconfig.build.json`.
- Published artifacts under `dist/` must contain zero runtime imports of `react`, `@deepseek-ai/*`,
  or `node:*`, and `.d.ts` files must not leak `@deepseek-ai/*` or `node:*` types.
- Run `pnpm run check` (`build`, `typecheck`, `test:unit`, and `build.mts --check`) and `pnpm pack --dry-run`.
