import type { SvgElement, SvgNode } from '@iconsome/svg'
import { elementPathId } from './tree.ts'

export interface ElementMeta {
  name?: string
  hidden?: boolean
  locked?: boolean
}

export type ElementMetaMap = Record<string, ElementMeta>

export function getElementMeta(meta: ElementMetaMap, id: string): ElementMeta {
  return meta[id] ?? {}
}

export function setElementMeta(meta: ElementMetaMap, id: string, patch: ElementMeta): ElementMetaMap {
  const next: ElementMeta = {
    ...meta[id],
    ...patch,
  }
  if (next.name !== undefined && next.name.trim() === '')
    delete next.name
  if (!next.hidden)
    delete next.hidden
  if (!next.locked)
    delete next.locked
  const result: ElementMetaMap = { ...meta }
  if (Object.keys(next).length === 0)
    delete result[id]
  else
    result[id] = next
  return result
}

export function pruneElementMeta(meta: ElementMetaMap, validIds: ReadonlySet<string>): ElementMetaMap {
  const result: ElementMetaMap = {}
  for (const [id, entry] of Object.entries(meta)) {
    if (validIds.has(id))
      result[id] = entry
  }
  return result
}

/** Captures metadata keyed by element object identity so reorder/delete/duplicate can remap paths. */
export function captureMetaByElement(children: readonly SvgNode[], meta: ElementMetaMap): Map<SvgElement, ElementMeta> {
  const map = new Map<SvgElement, ElementMeta>()
  children.forEach((child, index) => {
    if (child.type !== 'element')
      return
    const entry = meta[elementPathId([index])]
    if (entry && Object.keys(entry).length > 0)
      map.set(child, entry)
  })
  return map
}

/** Rebuilds metadata keyed by current child index using captured element object identities. */
export function rebuildMetaFromElementMap(children: readonly SvgNode[], captured: ReadonlyMap<SvgElement, ElementMeta>): ElementMetaMap {
  const result: ElementMetaMap = {}
  children.forEach((child, index) => {
    if (child.type !== 'element')
      return
    const entry = captured.get(child)
    if (entry)
      result[elementPathId([index])] = entry
  })
  return result
}

export function cloneSvgElement(element: SvgElement): SvgElement {
  return {
    ...element,
    attributes: element.attributes.map(attribute => ({ ...attribute })),
    children: element.children.map(child => child.type === 'element'
      ? cloneSvgElement(child)
      : { ...child }),
  }
}
