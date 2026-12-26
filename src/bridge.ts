/**
 * Consumer-side connection bridge and optional Cordis injection helpers for
 * `@miorin/dsh-activity-bus`.
 */

import {
  ACTIVITY_HUB_SERVICE,
  isActivityHubV1,
  type ActivitySource,
  type ReadableSource,
  type SidebarActivityHubV1,
} from './protocol.js'

/** Connection state reported by {@link ActivityHubBridge}. */
export type ActivityHubConnectionStatus = 'missing' | 'upgrade' | 'connected'

/** Discriminated connection snapshot tracking absent, incompatible, or live hubs. */
export type ActivityHubConnection<THub extends SidebarActivityHubV1 = SidebarActivityHubV1> =
  | { readonly status: 'missing'; readonly hub: null }
  | { readonly status: 'upgrade'; readonly hub: null }
  | { readonly status: 'connected'; readonly hub: THub }

/** Stateful consumer bridge safe for `useSyncExternalStore`. */
export interface ActivityHubBridge<THub extends SidebarActivityHubV1 = SidebarActivityHubV1> {
  readonly connection: ReadableSource<ActivityHubConnection<THub>>
  readonly available: ReadableSource<boolean>
  attach(candidate: unknown): () => void
  dispose(): void
}

/** Minimal Cordis scope returned by `ctx.inject(['sidebarActivityHub'], ...)`. */
export interface ActivityInjectionScope {
  get(name: string): unknown
  effect(execute: () => () => void, label?: string): unknown
}

/** Minimal Cordis context capable of optional service injection. */
export interface ActivityInjectableContext<
  TScope extends ActivityInjectionScope = ActivityInjectionScope,
> {
  inject?(deps: string[], callback: (scope: TScope) => void): unknown
}

/** Options for {@link connectActivityHub}. */
export interface ConnectActivityHubOptions<
  THub extends SidebarActivityHubV1 = SidebarActivityHubV1,
  TScope extends ActivityInjectionScope = ActivityInjectionScope,
> {
  readonly service?: string
  readonly guard?: (value: unknown) => value is THub
  readonly label?: string
  readonly onConnected: (hub: THub, scope: TScope) => (() => void) | void
  readonly onIncompatible?: (candidate: unknown, scope: TScope) => (() => void) | void
}

const MISSING_CONNECTION: ActivityHubConnection<never> = { status: 'missing', hub: null }
const UPGRADE_CONNECTION: ActivityHubConnection<never> = { status: 'upgrade', hub: null }

function notifyListeners(listeners: ReadonlySet<() => void>): void {
  for (const listener of [...listeners]) {
    if (!listeners.has(listener)) continue
    try {
      listener()
    } catch {
      // A failing subscriber must not break hub transitions or other listeners.
    }
  }
}

/**
 * Create a token-fenced connection bridge tracking `'missing' | 'upgrade' | 'connected'`
 * states for an optional activity hub service.
 */
export function createActivityHubBridge<THub extends SidebarActivityHubV1 = SidebarActivityHubV1>(
  guard: (value: unknown) => value is THub = isActivityHubV1 as (value: unknown) => value is THub,
): ActivityHubBridge<THub> {
  let state: ActivityHubConnection<THub> = MISSING_CONNECTION
  let token = 0
  let disposed = false
  const connectionListeners = new Set<() => void>()
  const availableListeners = new Set<() => void>()

  const emit = (next: ActivityHubConnection<THub>): void => {
    if (state.status === next.status && state.hub === next.hub) return
    const wasAvailable = state.status === 'connected'
    state = next
    const isAvailable = state.status === 'connected'
    notifyListeners(connectionListeners)
    if (wasAvailable !== isAvailable) notifyListeners(availableListeners)
  }

  return {
    connection: {
      getSnapshot: () => state,
      subscribe(listener) {
        if (disposed) return () => {}
        connectionListeners.add(listener)
        return () => { connectionListeners.delete(listener) }
      },
    },
    available: {
      getSnapshot: () => state.status === 'connected',
      subscribe(listener) {
        if (disposed) return () => {}
        availableListeners.add(listener)
        return () => { availableListeners.delete(listener) }
      },
    },
    attach(candidate) {
      if (disposed) return () => {}
      const activeToken = ++token
      emit(guard(candidate) ? { status: 'connected', hub: candidate } : UPGRADE_CONNECTION)
      return () => {
        if (!disposed && token === activeToken) emit(MISSING_CONNECTION)
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      token += 1
      state = MISSING_CONNECTION
      connectionListeners.clear()
      availableListeners.clear()
    },
  }
}

/**
 * Subscribe to the optional activity hub service on a Cordis context, validating
 * compatibility with `options.guard` and binding cleanup to the injected scope effect.
 */
export function connectActivityHub<
  THub extends SidebarActivityHubV1 = SidebarActivityHubV1,
  TScope extends ActivityInjectionScope = ActivityInjectionScope,
>(
  ctx: ActivityInjectableContext<TScope>,
  options: ConnectActivityHubOptions<THub, TScope>,
): unknown {
  if (typeof ctx.inject !== 'function') return undefined
  const serviceName = options.service ?? ACTIVITY_HUB_SERVICE
  const guard = options.guard ?? (isActivityHubV1 as (value: unknown) => value is THub)
  const label = options.label ?? `${serviceName}: bridge`

  return ctx.inject([serviceName], scope => {
    const candidate = scope.get(serviceName)
    if (!guard(candidate)) {
      if (options.onIncompatible === undefined) return
      scope.effect(() => options.onIncompatible?.(candidate, scope) ?? (() => {}), `${label} (incompatible)`)
      return
    }
    scope.effect(() => options.onConnected(candidate, scope) ?? (() => {}), label)
  })
}

/**
 * Register a source conditionally when supported by the hub, falling back to
 * `registerSource` with an optional legacy `fallbackId` on older v1 hosts.
 */
export function registerConditionalOrFallbackSource(
  hub: SidebarActivityHubV1,
  source: ActivitySource,
  suppressedBy: readonly string[],
  fallbackId?: string,
): () => void {
  if (typeof hub.registerConditionalSource === 'function') {
    return hub.registerConditionalSource(source, suppressedBy)
  }
  return hub.registerSource(fallbackId === undefined ? source : { ...source, id: fallbackId })
}
