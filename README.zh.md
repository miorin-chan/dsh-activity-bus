# @miorin/dsh-activity-bus

面向 DeepSeek Harness 客户端插件的跨会话实时动态契约、能力守卫、标准化函数与 Cordis 消费端连接桥接包（`L0-shared`）。

设计边界与成功标准见 [DESIGN.md](DESIGN.md)，英文文档见 [README.md](README.md)。

## 安装

作为 `devDependencies` 安装，由插件构建工具内联进 `client.js`，保持零运行时依赖：

```sh
pnpm add -D @miorin/dsh-activity-bus
```

`react` 为可选 `peerDependency`，仅用于 `renderOverlay` 的 `import type { ReactNode }` 类型声明。

## 导出

- `@miorin/dsh-activity-bus/protocol`
  - 服务名常量：`ACTIVITY_HUB_SERVICE`（`'sidebarActivityHub'`）、`ACTIVITY_BUS_SERVICE`
  - 统一类型：`ReadableSource<T>`、`ActivityUrgency`、`ActivityTone`、`ActivityReceipt`、
    `ActivitySubscribePolicy`、`ActivityItem`、`ActivityRow`、`ActivityFeedSnapshot`、`ActivitySourceStatus`、
    `ActivitySurfaceState`、`ActivityActivateContext`、`ActivitySurfaceActivateContext`、
    `ActivityOverlayContext`、`ActivitySource`、`SidebarActivityHubV1`、`ConditionalActivityHubV1`、`ActivityFeedHubV1`
  - 能力守卫：`isReadableSource`（`isHostObservable`）、`isActivityHubV1`、`supportsConditionalSources`、
    `supportsActivityFeed`
  - 标准化函数：`defaultToneFor`、`normalizeActivityItem`（`normalizeItem`）、
    `normalizeActivityStatus`（`normalizeStatus`）
- `@miorin/dsh-activity-bus/bridge`
  - `createActivityHubBridge(guard?)`：带令牌隔离的 `'missing' | 'upgrade' | 'connected'` 连接状态机（暴
    露 `connection` 与 `available` 两个 `ReadableSource`）
  - `connectActivityHub(ctx, options)`：封装可选 `ctx.inject(['sidebarActivityHub'], ...)` 与兼容性分支
  - `registerConditionalOrFallbackSource(hub, source, suppressedBy, fallbackId?)`
- `@miorin/dsh-activity-bus`：重新导出上述全部符号。

## 用法

```ts
import {
  connectActivityHub,
  createActivityHubBridge,
  supportsActivityFeed,
} from '@miorin/dsh-activity-bus'

const bridge = createActivityHubBridge(supportsActivityFeed)

connectActivityHub(ctx, {
  guard: supportsActivityFeed,
  onConnected: hub => bridge.attach(hub),
  onIncompatible: candidate => bridge.attach(candidate),
})
```

## 验证

```sh
pnpm run check
pnpm pack --dry-run
```
