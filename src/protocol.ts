/**
 * Canonical cross-session live activity protocol types, capability guards, and
 * normalizers for DeepSeek Harness client plugins sharing `sidebarActivityHub`.
 */

import type { ReactNode } from 'react'

/** Cordis service name registered by the live activity host (`sidebarActivityHub`). */
export const ACTIVITY_HUB_SERVICE = 'sidebarActivityHub' as const

/** Generic alias for {@link ACTIVITY_HUB_SERVICE}. */
export const ACTIVITY_BUS_SERVICE = ACTIVITY_HUB_SERVICE

/** Structural observable snapshot contract (compatible with DSH HostObservable). */
export interface ReadableSource<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

/** Priority tier controlling sort order and attention expansion behavior. */
export type ActivityUrgency = 'attention' | 'warning' | 'active' | 'info'

/** Canonical semantic dot/badge tone shared by producers, host, and presentation surfaces. */
export type ActivityTone = 'warn' | 'brand' | 'business' | 'success' | 'error' | 'neutral'

/** Transient completion receipt status kept in place briefly before dismissal. */
export type ActivityReceipt = 'success' | 'error'

/** Whether a source stays subscribed continuously or only while a surface is visible. */
export type ActivitySubscribePolicy = 'always' | 'surface-visible'

/** Single cross-session live activity entry published by a source plugin. */
export interface ActivityItem {
  readonly id: string
  readonly title: string
  readonly kindLabel: string
  readonly subtitle?: string
  readonly meta?: string
  readonly urgency: ActivityUrgency
  readonly tone?: ActivityTone
  readonly timestamp: number
  readonly interactive?: boolean
  readonly active?: boolean
  /** Current page highlight, independent of an expanded review dialog. */
  readonly current?: boolean
  readonly receipt?: ActivityReceipt
  readonly tooltip?: string
  readonly ariaHasPopup?: 'dialog' | 'menu'
  readonly sessionId?: string
}

/** Sorted row projection combining an item with its owning source identity. */
export interface ActivityRow {
  readonly key: string
  readonly sourceId: string
  readonly sourceOrder: number
  readonly item: ActivityItem
}

/** Read-only aggregate feed snapshot exposed to external presentation surfaces. */
export interface ActivityFeedSnapshot {
  readonly rows: readonly ActivityRow[]
  readonly attentionKeys: readonly string[]
  readonly attentionRevision: number
}

/** Optional health/loading status published alongside a source's items. */
export interface ActivitySourceStatus {
  readonly phase: 'ready' | 'loading' | 'unavailable'
  readonly message?: string
}

/** Visibility state of the primary activity hub presentation surfaces. */
export interface ActivitySurfaceState {
  readonly wide: boolean
  readonly popoverOpen: boolean
  /** The dialog surface shows the same list over the page; sources predating it never read it. */
  readonly dialogOpen: boolean
  readonly listVisible: boolean
}

/** Context handed to source `onActivate` and `onContextMenu` callbacks. */
export interface ActivityActivateContext {
  readonly rowElement: HTMLButtonElement
  readonly event: MouseEvent
  readonly surface: 'sidebar' | 'popover' | 'overlay'
  readonly closePopover: () => void
  readonly focusHeading: () => void
}

/** Context passed by an external presentation surface delegating activation to the hub. */
export interface ActivitySurfaceActivateContext {
  readonly rowElement: HTMLButtonElement
  readonly event: MouseEvent
  readonly surface: 'sidebar' | 'popover' | 'overlay'
  readonly closePopover?: () => void
  readonly focusFallback?: () => void
}

/** Context handed to a source's optional `renderOverlay` renderer. */
export interface ActivityOverlayContext {
  readonly wide: boolean
  readonly closePopover: () => void
  readonly focusHeading: () => void
}

/** Activity producer registered with the live activity bus. */
export interface ActivitySource {
  readonly id: string
  readonly order?: number
  readonly subscribeWhen?: ActivitySubscribePolicy
  readonly items: ReadableSource<readonly ActivityItem[]>
  readonly status?: ReadableSource<ActivitySourceStatus>
  readonly keepMounted?: ReadableSource<boolean>
  readonly onActivate?: (itemId: string, context: ActivityActivateContext) => void
  readonly onContextMenu?: (itemId: string, context: ActivityActivateContext) => void
  readonly renderOverlay?: (context: ActivityOverlayContext) => ReactNode
}

/** Base version 1 live activity bus service contract. */
export interface SidebarActivityHubV1 {
  readonly version: 1
  readonly surface: ReadableSource<ActivitySurfaceState>
  registerSource(source: ActivitySource): () => void
  /** Optional on older v1 hosts. Suspend while any named registration exists, even if its feed is empty. */
  registerConditionalSource?(source: ActivitySource, suppressedBy: readonly string[]): () => void
  /** Optional on older v1 hosts. Read-only projection of unified sorted rows and attention keys. */
  readonly feed?: ReadableSource<ActivityFeedSnapshot>
  /** Optional on older v1 hosts. Delegate activation from an external presentation surface. */
  activate?(sourceId: string, itemId: string, context: ActivitySurfaceActivateContext, expected?: ActivityItem): void
  /** Optional on older v1 hosts. Reference-counted suppressor for sidebar auto-expand on attention items. */
  suppressAutoExpand?(): () => void
}

/** Narrowed v1 contract guaranteeing `registerConditionalSource`. */
export interface ConditionalActivityHubV1 extends SidebarActivityHubV1 {
  registerConditionalSource(source: ActivitySource, suppressedBy: readonly string[]): () => void
}

/** Narrowed v1 contract guaranteeing `feed` and `activate` for external surfaces. */
export interface ActivityFeedHubV1 extends SidebarActivityHubV1 {
  readonly feed: ReadableSource<ActivityFeedSnapshot>
  activate(sourceId: string, itemId: string, context: ActivitySurfaceActivateContext, expected?: ActivityItem): void
}

const URGENCIES = new Set<string>(['attention', 'warning', 'active', 'info'])
const TONES = new Set<string>(['warn', 'brand', 'business', 'success', 'error', 'neutral'])
const RECEIPTS = new Set<string>(['success', 'error'])
const PHASES = new Set<string>(['ready', 'loading', 'unavailable'])

/** Check whether an unknown value implements {@link ReadableSource}. */
export function isReadableSource<T>(value: unknown): value is ReadableSource<T> {
  return typeof value === 'object' && value !== null
    && 'getSnapshot' in value && typeof value.getSnapshot === 'function'
    && 'subscribe' in value && typeof value.subscribe === 'function'
}

/** Compatibility alias for {@link isReadableSource}. */
export const isHostObservable = isReadableSource

/** Check whether an unknown value implements the base {@link SidebarActivityHubV1} contract. */
export function isActivityHubV1(value: unknown): value is SidebarActivityHubV1 {
  return typeof value === 'object' && value !== null
    && 'version' in value && value.version === 1
    && 'registerSource' in value && typeof value.registerSource === 'function'
    && 'surface' in value && isReadableSource(value.surface)
}

/** Check whether a hub supports conditional source suppression (`registerConditionalSource`). */
export function supportsConditionalSources(value: unknown): value is ConditionalActivityHubV1 {
  return isActivityHubV1(value) && typeof value.registerConditionalSource === 'function'
}

/** Check whether a hub exposes the unified `feed` snapshot and `activate()` delegation. */
export function supportsActivityFeed(value: unknown): value is ActivityFeedHubV1 {
  return isActivityHubV1(value) && isReadableSource(value.feed) && typeof value.activate === 'function'
}

/** Derive the canonical default tone for an item's urgency and optional receipt. */
export function defaultToneFor(urgency: ActivityUrgency, receipt?: ActivityReceipt): ActivityTone {
  if (receipt !== undefined) return receipt
  if (urgency === 'attention' || urgency === 'warning') return 'warn'
  if (urgency === 'active') return 'business'
  return 'neutral'
}

/** Validate and normalize a raw activity item, returning `undefined` for malformed inputs. */
export function normalizeActivityItem(raw: unknown): ActivityItem | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const record = raw as Record<string, unknown>
  if (typeof record.id !== 'string' || record.id === '') return undefined
  if (typeof record.title !== 'string' || record.title.trim() === '') return undefined
  if (typeof record.kindLabel !== 'string' || record.kindLabel.trim() === '') return undefined
  if (typeof record.urgency !== 'string' || !URGENCIES.has(record.urgency)) return undefined
  const timestamp = typeof record.timestamp === 'number' && Number.isFinite(record.timestamp) ? record.timestamp : 0
  const urgency = record.urgency as ActivityUrgency
  const receipt = typeof record.receipt === 'string' && RECEIPTS.has(record.receipt)
    ? record.receipt as ActivityReceipt
    : undefined
  const tone = typeof record.tone === 'string' && TONES.has(record.tone)
    ? record.tone as ActivityTone
    : defaultToneFor(urgency, receipt)
  const ariaHasPopup = record.ariaHasPopup === 'dialog' || record.ariaHasPopup === 'menu'
    ? record.ariaHasPopup
    : undefined
  return {
    id: record.id,
    title: record.title,
    kindLabel: record.kindLabel,
    subtitle: typeof record.subtitle === 'string' && record.subtitle !== '' ? record.subtitle : undefined,
    meta: typeof record.meta === 'string' && record.meta !== '' ? record.meta : undefined,
    urgency,
    tone,
    timestamp,
    interactive: record.interactive !== false && receipt === undefined,
    active: record.active === true,
    current: record.current === true,
    receipt,
    tooltip: typeof record.tooltip === 'string' && record.tooltip !== '' ? record.tooltip : undefined,
    ariaHasPopup,
    sessionId: typeof record.sessionId === 'string' && record.sessionId.trim() !== '' ? record.sessionId : undefined,
  }
}

/** Compatibility alias for {@link normalizeActivityItem}. */
export const normalizeItem = normalizeActivityItem

/** Validate and normalize a raw source status snapshot. */
export function normalizeActivityStatus(raw: unknown): ActivitySourceStatus | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const record = raw as Record<string, unknown>
  if (typeof record.phase !== 'string' || !PHASES.has(record.phase)) return undefined
  return {
    phase: record.phase as ActivitySourceStatus['phase'],
    message: typeof record.message === 'string' && record.message.trim() !== '' ? record.message : undefined,
  }
}

/** Compatibility alias for {@link normalizeActivityStatus}. */
export const normalizeStatus = normalizeActivityStatus
