import type { CompositionDocument, IconLayer, Layer } from './composition.ts'
import type { NamespaceRegistry, ResolvedIcon } from './reference.ts'
import { normalizeComposition } from './composition.ts'
import { WeaveReferenceError } from './reference.ts'

/** Snapshot of a resolved icon reference captured when a composition is saved. */
export interface ReferenceSnapshot {
  reference: string
  canonicalName: string
  namespaceVersion: string | null
  width: number
  height: number
}

export type ReferenceStatus
  = | 'ok'
    | 'changed'
    | 'invalid-reference'
    | 'namespace-not-found'
    | 'icon-not-found'

export interface ReferenceChange {
  field: 'reference' | 'canonicalName' | 'namespaceVersion' | 'width' | 'height'
  previous: string | number | null
  current: string | number | null
}

export interface CompositionReferenceEntry {
  layerId: string
  reference: string
  status: ReferenceStatus
  /** True when the layer reference is missing or the resolved data differs from the snapshot. */
  stale: boolean
  message: string
  resolved: ResolvedIcon | null
  snapshot: ReferenceSnapshot | null
  changes: ReferenceChange[]
}

export interface CompositionReferenceReport {
  entries: CompositionReferenceEntry[]
  /** Layers whose references cannot be resolved (invalid / missing namespace / missing icon). */
  missing: CompositionReferenceEntry[]
  /** Layers whose resolved icon or namespace version differs from the saved snapshot. */
  changed: CompositionReferenceEntry[]
  hasIssues: boolean
  issueLayerIds: string[]
}

export interface CompositionReResolveResult {
  document: CompositionDocument
  snapshots: Record<string, ReferenceSnapshot>
  report: CompositionReferenceReport
  resolved: ResolvedIcon[]
  unresolvedLayerIds: string[]
}

/** Returns the namespace `info.version` when declared, otherwise `null`. */
export function namespaceVersionOf(registry: NamespaceRegistry, prefix: string): string | null {
  const version = registry.get(prefix)?.info?.version
  return typeof version === 'string' && version !== ''
    ? version
    : null
}

/** Captures a comparable snapshot for a resolved icon. */
export function createReferenceSnapshot(resolved: ResolvedIcon, registry: NamespaceRegistry): ReferenceSnapshot {
  return {
    reference: resolved.reference,
    canonicalName: resolved.canonicalName,
    namespaceVersion: namespaceVersionOf(registry, resolved.prefix),
    width: resolved.width,
    height: resolved.height,
  }
}

/** Captures snapshots for all resolvable icon layers in a composition, keyed by layer id. */
export function createReferenceSnapshots(
  doc: CompositionDocument,
  registry: NamespaceRegistry,
): Record<string, ReferenceSnapshot> {
  const canonical = normalizeComposition(doc)
  const snapshots: Record<string, ReferenceSnapshot> = {}
  const layers = collectIconLayers(canonical.layers).sort((a, b) => compareStrings(a.id, b.id))
  for (const layer of layers) {
    try {
      const resolved = registry.resolve(layer.reference)
      snapshots[layer.id] = createReferenceSnapshot(resolved, registry)
    }
    catch (error) {
      if (!(error instanceof WeaveReferenceError))
        throw error
    }
  }
  return snapshots
}

/**
 * Checks every icon layer reference against the registry and optional saved snapshots.
 * Detects missing references and namespace version / resolution changes without blocking.
 */
export function inspectCompositionReferences(
  doc: CompositionDocument,
  registry: NamespaceRegistry,
  snapshots: Record<string, ReferenceSnapshot> = {},
): CompositionReferenceReport {
  const canonical = normalizeComposition(doc)
  const entries: CompositionReferenceEntry[] = []

  for (const layer of collectIconLayers(canonical.layers)) {
    const snapshot = snapshots[layer.id] ?? null
    let resolved: ResolvedIcon | null = null
    try {
      resolved = registry.resolve(layer.reference)
    }
    catch (error) {
      if (!(error instanceof WeaveReferenceError))
        throw error
      const status = error.code === 'invalid-reference'
        ? 'invalid-reference'
        : error.code === 'namespace-not-found'
          ? 'namespace-not-found'
          : 'icon-not-found'
      entries.push({
        layerId: layer.id,
        reference: layer.reference,
        status,
        stale: true,
        message: error.message,
        resolved: null,
        snapshot,
        changes: [],
      })
      continue
    }

    const changes: ReferenceChange[] = []
    if (snapshot) {
      pushChangeIfDifferent(changes, 'reference', snapshot.reference, resolved.reference)
      pushChangeIfDifferent(changes, 'canonicalName', snapshot.canonicalName, resolved.canonicalName)
      pushChangeIfDifferent(
        changes,
        'namespaceVersion',
        snapshot.namespaceVersion,
        namespaceVersionOf(registry, resolved.prefix),
      )
      pushChangeIfDifferent(changes, 'width', snapshot.width, resolved.width)
      pushChangeIfDifferent(changes, 'height', snapshot.height, resolved.height)
    }

    if (changes.length > 0) {
      entries.push({
        layerId: layer.id,
        reference: layer.reference,
        status: 'changed',
        stale: true,
        message: describeChanges(layer.reference, changes),
        resolved,
        snapshot,
        changes,
      })
    }
    else {
      entries.push({
        layerId: layer.id,
        reference: layer.reference,
        status: 'ok',
        stale: false,
        message: '',
        resolved,
        snapshot,
        changes,
      })
    }
  }

  const missing = entries.filter(entry => entry.status !== 'ok' && entry.status !== 'changed')
  const changed = entries.filter(entry => entry.status === 'changed')
  return {
    entries,
    missing,
    changed,
    hasIssues: missing.length > 0 || changed.length > 0,
    issueLayerIds: entries.filter(entry => entry.stale).map(entry => entry.layerId),
  }
}

/**
 * Re-resolves all references against the current namespaces, refreshing snapshots while leaving
 * the composition document (and therefore every layer transform) untouched.
 */
export function reResolveCompositionReferences(
  doc: CompositionDocument,
  registry: NamespaceRegistry,
): CompositionReResolveResult {
  const canonical = normalizeComposition(doc)
  const snapshots = createReferenceSnapshots(canonical, registry)
  const report = inspectCompositionReferences(canonical, registry, snapshots)
  const resolved = report.entries
    .map(entry => entry.resolved)
    .filter((icon): icon is ResolvedIcon => icon !== null)
  return {
    document: canonical,
    snapshots,
    report,
    resolved,
    unresolvedLayerIds: report.missing.map(entry => entry.layerId),
  }
}

function collectIconLayers(layers: Layer[]): IconLayer[] {
  const result: IconLayer[] = []
  const visit = (current: Layer[]): void => {
    for (const layer of current) {
      if (layer.type === 'icon')
        result.push(layer)
      else if (layer.type === 'group')
        visit(layer.children)
    }
  }
  visit(layers)
  return result
}

function pushChangeIfDifferent(
  changes: ReferenceChange[],
  field: ReferenceChange['field'],
  previous: string | number | null,
  current: string | number | null,
): void {
  if (previous !== current)
    changes.push({ field, previous, current })
}

function describeChanges(reference: string, changes: ReferenceChange[]): string {
  const parts = changes.map(change => describeChange(change))
  return `引用 ${reference} 与保存时相比已变化：${parts.join('；')}`
}

function describeChange(change: ReferenceChange): string {
  switch (change.field) {
    case 'reference':
      return `引用 ${formatValue(change.previous)} → ${formatValue(change.current)}`
    case 'canonicalName':
      return `图标 ${formatValue(change.previous)} → ${formatValue(change.current)}`
    case 'namespaceVersion':
      return `命名空间版本 ${formatValue(change.previous)} → ${formatValue(change.current)}`
    case 'width':
      return `宽度 ${formatValue(change.previous)} → ${formatValue(change.current)}`
    case 'height':
      return `高度 ${formatValue(change.previous)} → ${formatValue(change.current)}`
  }
}

function formatValue(value: string | number | null): string {
  return value === null
    ? '未声明'
    : String(value)
}

function compareStrings(a: string, b: string): number {
  if (a === b)
    return 0
  return a < b
    ? -1
    : 1
}
