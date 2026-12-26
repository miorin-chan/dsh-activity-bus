import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import {
  ACTIVITY_BUS_SERVICE,
  ACTIVITY_HUB_SERVICE,
  connectActivityHub,
  createActivityHubBridge,
  defaultToneFor,
  isActivityHubV1,
  isHostObservable,
  isReadableSource,
  normalizeActivityItem,
  normalizeActivityStatus,
  registerConditionalOrFallbackSource,
  supportsActivityFeed,
  supportsConditionalSources,
  type ActivityItem,
  type ActivitySource,
  type ReadableSource,
  type SidebarActivityHubV1,
} from '../dist/index.js'

function makeSource<T>(initial: T): ReadableSource<T> {
  return {
    getSnapshot: () => initial,
    subscribe: () => () => {},
  }
}

function makeBaseHub(extra: Partial<SidebarActivityHubV1> = {}): SidebarActivityHubV1 {
  return {
    version: 1,
    surface: makeSource({ wide: true, popoverOpen: false, dialogOpen: false, listVisible: true }),
    registerSource: () => () => {},
    ...extra,
  }
}

test('service constants and capability guards distinguish base, conditional, feed, and invalid hosts', () => {
  assert.equal(ACTIVITY_HUB_SERVICE, 'sidebarActivityHub')
  assert.equal(ACTIVITY_BUS_SERVICE, ACTIVITY_HUB_SERVICE)

  assert.equal(isReadableSource(null), false)
  assert.equal(isReadableSource({ getSnapshot: () => 1 }), false)
  const observable = makeSource(1)
  assert.equal(isReadableSource(observable), true)
  assert.equal(isHostObservable(observable), true)

  assert.equal(isActivityHubV1(null), false)
  assert.equal(isActivityHubV1({ version: 2, surface: observable, registerSource: () => () => {} }), false)
  assert.equal(isActivityHubV1({ version: 1, surface: {}, registerSource: () => () => {} }), false)

  const base = makeBaseHub()
  assert.equal(isActivityHubV1(base), true)
  assert.equal(supportsConditionalSources(base), false)
  assert.equal(supportsActivityFeed(base), false)

  const conditional = makeBaseHub({ registerConditionalSource: () => () => {} })
  assert.equal(supportsConditionalSources(conditional), true)
  assert.equal(supportsActivityFeed(conditional), false)

  const withFeed = makeBaseHub({
    feed: makeSource({ rows: [], attentionKeys: [], attentionRevision: 0 }),
    activate: () => {},
  })
  assert.equal(supportsActivityFeed(withFeed), true)
  assert.equal(supportsConditionalSources(withFeed), false)
})

test('defaultToneFor and normalizers enforce valid items, receipts, tones, and statuses', () => {
  assert.equal(defaultToneFor('attention'), 'warn')
  assert.equal(defaultToneFor('warning'), 'warn')
  assert.equal(defaultToneFor('active'), 'business')
  assert.equal(defaultToneFor('info'), 'neutral')
  assert.equal(defaultToneFor('info', 'success'), 'success')
  assert.equal(defaultToneFor('attention', 'error'), 'error')

  assert.equal(normalizeActivityItem(null), undefined)
  assert.equal(normalizeActivityItem({ id: '', title: 'x', kindLabel: 'y', urgency: 'info' }), undefined)
  assert.equal(normalizeActivityItem({ id: '1', title: '   ', kindLabel: 'y', urgency: 'info' }), undefined)
  assert.equal(normalizeActivityItem({ id: '1', title: 'x', kindLabel: '', urgency: 'info' }), undefined)
  assert.equal(normalizeActivityItem({ id: '1', title: 'x', kindLabel: 'y', urgency: 'bogus' }), undefined)

  const normalized = normalizeActivityItem({
    id: 'a1',
    title: 'Approve',
    kindLabel: 'Tool',
    subtitle: '',
    meta: 'now',
    urgency: 'attention',
    tone: 'brand',
    timestamp: Number.NaN,
    receipt: 'success',
    interactive: true,
    ariaHasPopup: 'dialog',
    sessionId: '  ',
  })
  assert.deepEqual(normalized, {
    id: 'a1',
    title: 'Approve',
    kindLabel: 'Tool',
    subtitle: undefined,
    meta: 'now',
    urgency: 'attention',
    tone: 'brand',
    timestamp: 0,
    interactive: false,
    active: false,
    current: false,
    receipt: 'success',
    tooltip: undefined,
    ariaHasPopup: 'dialog',
    sessionId: undefined,
  })

  const fallbackTone = normalizeActivityItem({
    id: 'a2',
    title: 'Build',
    kindLabel: 'Job',
    urgency: 'active',
    tone: 'muted',
    timestamp: 42,
  })
  assert.equal(fallbackTone?.tone, 'business')
  assert.equal(fallbackTone?.interactive, true)

  assert.equal(normalizeActivityStatus({ phase: 'bad' }), undefined)
  assert.deepEqual(normalizeActivityStatus({ phase: 'loading', message: '   ' }), {
    phase: 'loading',
    message: undefined,
  })
  assert.deepEqual(normalizeActivityStatus({ phase: 'unavailable', message: 'offline' }), {
    phase: 'unavailable',
    message: 'offline',
  })
})

test('createActivityHubBridge tracks missing/upgrade/connected states, fences stale detaches, and isolates listener errors', () => {
  const bridge = createActivityHubBridge(supportsActivityFeed)
  const states: string[] = []
  const availabilities: boolean[] = []

  bridge.connection.subscribe(() => {
    throw new Error('broken listener')
  })
  bridge.connection.subscribe(() => {
    states.push(bridge.connection.getSnapshot().status)
  })
  bridge.available.subscribe(() => {
    availabilities.push(bridge.available.getSnapshot())
  })

  assert.deepEqual(bridge.connection.getSnapshot(), { status: 'missing', hub: null })
  assert.equal(bridge.available.getSnapshot(), false)

  const detachOld = bridge.attach(makeBaseHub())
  assert.deepEqual(bridge.connection.getSnapshot(), { status: 'upgrade', hub: null })
  assert.equal(bridge.available.getSnapshot(), false)

  const feedHub = makeBaseHub({
    feed: makeSource({ rows: [], attentionKeys: [], attentionRevision: 0 }),
    activate: () => {},
  })
  const detachNew = bridge.attach(feedHub)
  assert.equal(bridge.connection.getSnapshot().status, 'connected')
  assert.equal(bridge.available.getSnapshot(), true)

  // Stale detach must not clobber the newer attachment.
  detachOld()
  assert.equal(bridge.connection.getSnapshot().status, 'connected')
  assert.equal(bridge.available.getSnapshot(), true)

  detachNew()
  assert.deepEqual(bridge.connection.getSnapshot(), { status: 'missing', hub: null })
  assert.equal(bridge.available.getSnapshot(), false)

  assert.deepEqual(states, ['upgrade', 'connected', 'missing'])
  assert.deepEqual(availabilities, [true, false])

  bridge.dispose()
  const detachAfterDispose = bridge.attach(feedHub)
  detachAfterDispose()
  assert.equal(bridge.connection.getSnapshot().status, 'missing')
})

test('connectActivityHub routes compatible and incompatible services through scope effects', () => {
  const log: string[] = []
  let activeCandidate: unknown
  let activeCleanup: (() => void) | undefined

  const ctx = {
    inject(deps: string[], callback: (scope: { get(name: string): unknown; effect(fn: () => () => void, label?: string): unknown }) => void) {
      assert.deepEqual(deps, [ACTIVITY_HUB_SERVICE])
      callback({
        get: name => (name === ACTIVITY_HUB_SERVICE ? activeCandidate : undefined),
        effect(fn, label) {
          log.push(`effect:${label ?? ''}`)
          const cleanup = fn()
          assert.equal(typeof cleanup, 'function')
          activeCleanup = cleanup
        },
      })
    },
  }

  activeCandidate = { version: 0 }
  connectActivityHub(ctx, {
    label: 'test: hub',
    onConnected: () => {
      log.push('connected')
      return () => { log.push('disconnect-ok') }
    },
    onIncompatible: () => {
      log.push('incompatible')
      return () => { log.push('disconnect-bad') }
    },
  })
  activeCleanup?.()

  activeCandidate = makeBaseHub()
  connectActivityHub(ctx, {
    label: 'test: hub',
    onConnected: () => {
      log.push('connected')
      return () => { log.push('disconnect-ok') }
    },
  })
  activeCleanup?.()

  // Returning void from onConnected still supplies a callable no-op disposer to Cordis effect().
  connectActivityHub(ctx, {
    label: 'test: noop',
    onConnected: () => {
      log.push('connected-noop')
    },
  })
  activeCleanup?.()

  assert.equal(connectActivityHub({}, { onConnected: () => {} }), undefined)

  assert.deepEqual(log, [
    'effect:test: hub (incompatible)',
    'incompatible',
    'disconnect-bad',
    'effect:test: hub',
    'connected',
    'disconnect-ok',
    'effect:test: noop',
    'connected-noop',
  ])
})

test('registerConditionalOrFallbackSource delegates conditionally or falls back with legacy id', () => {
  const calls: string[] = []
  const source: ActivitySource = {
    id: 'new.id',
    items: makeSource<readonly ActivityItem[]>([]),
  }

  const conditionalHub = makeBaseHub({
    registerConditionalSource(src, suppressedBy) {
      calls.push(`cond:${src.id}:${suppressedBy.join(',')}`)
      return () => { calls.push('unreg-cond') }
    },
  })
  const unregCond = registerConditionalOrFallbackSource(conditionalHub, source, ['legacy.id'], 'legacy.id')
  unregCond()

  const oldHub = makeBaseHub({
    registerSource(src) {
      calls.push(`base:${src.id}`)
      return () => { calls.push('unreg-base') }
    },
  })
  const unregOld = registerConditionalOrFallbackSource(oldHub, source, ['legacy.id'], 'legacy.id')
  unregOld()

  assert.deepEqual(calls, ['cond:new.id:legacy.id', 'unreg-cond', 'base:legacy.id', 'unreg-base'])
})

test('published dist artifacts contain no runtime react, @deepseek-ai/*, or node:* leaks', async () => {
  const distDir = new URL('../dist/', import.meta.url)
  const files = (await readdir(distDir)).sort()
  assert.ok(files.includes('index.js'))
  assert.ok(files.includes('protocol.js'))
  assert.ok(files.includes('bridge.js'))

  for (const file of files) {
    const text = await readFile(join(distDir.pathname, file), 'utf8')
    assert.doesNotMatch(text, /@deepseek-ai\//, `${file} leaked @deepseek-ai/*`)
    assert.doesNotMatch(text, /['"]node:/, `${file} leaked node:*`)
    if (file.endsWith('.js')) {
      assert.doesNotMatch(text, /['"]react['"]/, `${file} leaked runtime react import`)
    }
  }
})
