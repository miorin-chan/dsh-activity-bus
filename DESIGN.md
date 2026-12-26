# dsh-activity-bus 设计

本文记录 `@miorin/dsh-activity-bus` 的定位、公共契约边界与成功标准。
接入方式与导出列表见 [README.zh.md](README.zh.md)。

## 要解决的问题

工作区中 `dsh-activity-hub` 提供 `sidebarActivityHub` v1 运行时服务，而审批收件箱、提问收件箱、
后台任务、BYO 服务、ACP 会话与外部展示面插件各自维护了一份结构类型拷贝与守卫逻辑。
重复拷贝已经导致 `ActivityItem['tone']` 联合类型分叉（部分拷贝遗漏 `brand`，
外部展示面拷贝出现宿主不存在的 `muted` 并遗漏 `business` 与 `success`），
也迫使每个插件重复编写 `missing | upgrade | connected` 状态机与 `registerConditionalSource` 回退代码。

## 定位与边界

- **独立 L0 共享包**：提供方与所有消费方对称地在 `devDependencies` 中引用本包，构建期内联进各自 `client.js`，
  保持 `L0 共享包 → L1 插件` 的单向分层，不绑定任何插件的 `engines.dsh` 版本线 `dist-tag` 或 UI 形态。
- **契约与清洗（`./protocol`）**：集中维护 `ACTIVITY_HUB_SERVICE`（`sidebarActivityHub`）、
  统一六值 `ActivityTone`（`warn | brand | business | success | error | neutral`）、
`ActivityItem` / `ActivityRow` / `ActivityFeedSnapshot` / `ActivitySource` / `SidebarActivityHubV1` 类型、
能力守卫（`isReadableSource`、`isActivityHubV1`、`supportsConditionalSources`、
`supportsActivityFeed`）以及条目/状态标准化函数（`defaultToneFor`、`normalizeActivityItem`、
`normalizeActivityStatus`）。
- **消费端连接桥接（`./bridge`）**：提供零依赖的 `createActivityHubBridge`
  （维护 `missing | upgrade | connected` 状态快照并带令牌隔离）、
`connectActivityHub`（封装可选 `ctx.inject(['sidebarActivityHub'], ...)` 与兼容性分支）和
`registerConditionalOrFallbackSource`（在旧版 v1 宿主上自动回退 `registerSource`）。
- **不包含**：不引入 `dsh-activity-hub` 的聚合控制器、排序逻辑、侧栏/浮窗 UI 或 `localStorage` 偏好；
  运行期不依赖 `react`、`@deepseek-ai/*` 或 `node:*`。

## 成功标准

| 场景 | 可观察结果 |
| --- | --- |
| 单一契约来源 | 提供方与全部消费方共用同一份六值 `ActivityTone` 与 v1 接口定义，消除跨仓拷贝与类型分叉。 |
| 能力分级守卫 | 可准确区分基础 v1 宿主、支持 `registerConditionalSource` 的宿主与暴露 `feed` + `activate` 的宿主，拒绝畸形对象。 |
| 令牌隔离桥接 | 先后接入新旧候选时，旧候选的卸载函数不会把状态误重置为 `missing`；单个订阅者抛错不影响其他订阅者。 |
| 旧宿主条件回退 | 宿主支持 `registerConditionalSource` 时透传 `suppressedBy`；否则使用可选 `fallbackId` 调用 `registerSource`。 |
| 零运行时泄漏 | `dist/*.js` 不含 `react`、`@deepseek-ai/*`、`node:*` 运行时导入，`.d.ts` 不泄漏宿主或 Node 类型。 |
