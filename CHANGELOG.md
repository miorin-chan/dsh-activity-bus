# Changelog

## 0.1.1

- Narrow `ActivityInjectionScope.effect` to `execute: () => () => void`
  to match `@deepseek-ai/cordis`'s `SyncEffect` contract under `strictFunctionTypes`,
  and normalize `void` returns from `onConnected` / `onIncompatible` to no-op disposers inside `connectActivityHub`.

## 0.1.0

- Initial release extracting the canonical `sidebarActivityHub` v1 protocol types (with unified 6-value `ActivityTone`),
  capability guards, item/status normalizers, token-fenced connection bridge, Cordis optional injection helper,
  and conditional source fallback helper.
