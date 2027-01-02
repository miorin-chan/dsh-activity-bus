# @miorin/dsh-activity-bus

Cross-session live activity item, source, and feed contract with a Cordis consumer connection bridge
for DeepSeek Harness client plugins.

See [DESIGN.md](DESIGN.md) for boundaries and invariants, or [README.zh.md](README.zh.md) for Chinese docs.

## Install

Add as a `devDependency` so plugin bundlers inline the helpers with zero runtime dependencies:

```sh
pnpm add -D @miorin/dsh-activity-bus
```

`react` is an optional peer dependency used only as `import type { ReactNode }` for `renderOverlay`.

## Exports

- `@miorin/dsh-activity-bus/protocol`
  - Service name constants: `ACTIVITY_HUB_SERVICE` (`'sidebarActivityHub'`), `ACTIVITY_BUS_SERVICE`
  - Canonical types: `ReadableSource<T>`, `ActivityUrgency`, `ActivityTone`, `ActivityReceipt`,
    `ActivitySubscribePolicy`, `ActivityItem`, `ActivityRow`, `ActivityFeedSnapshot`, `ActivitySourceStatus`,
    `ActivitySurfaceState`, `ActivityActivateContext`, `ActivitySurfaceActivateContext`,
    `ActivityOverlayContext`, `ActivitySource`, `SidebarActivityHubV1`, `ConditionalActivityHubV1`, `ActivityFeedHubV1`
  - Guards: `isReadableSource` (`isHostObservable`), `isActivityHubV1`, `supportsConditionalSources`,
    `supportsActivityFeed`
  - Normalizers: `defaultToneFor`, `normalizeActivityItem` (`normalizeItem`),
    `normalizeActivityStatus` (`normalizeStatus`)
- `@miorin/dsh-activity-bus/bridge`
  - `createActivityHubBridge(guard?)`: token-fenced `'missing' | 'upgrade' | 'connected'` store with `connection`
    and `available` `ReadableSource`s
  - `connectActivityHub(ctx, options)`: optional `ctx.inject(['sidebarActivityHub'], ...)` wrapper
    with compatibility fallback
  - `registerConditionalOrFallbackSource(hub, source, suppressedBy, fallbackId?)`
- `@miorin/dsh-activity-bus`: re-exports both modules.

## Usage

```ts
import {
  connectActivityHub,
  createActivityHubBridge,
  registerConditionalOrFallbackSource,
  supportsActivityFeed,
} from '@miorin/dsh-activity-bus'

const bridge = createActivityHubBridge(supportsActivityFeed)

connectActivityHub(ctx, {
  guard: supportsActivityFeed,
  onConnected: hub => bridge.attach(hub),
  onIncompatible: candidate => bridge.attach(candidate),
})
```

## Verify

```sh
pnpm run check
pnpm pack --dry-run
```
