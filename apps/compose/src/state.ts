import type { Matrix } from '@iconsome/svg'
import type {
  BooleanOperation,
  CompositionDocument,
  GroupLayer,
  Layer,
  LayerTransform,
  NamespaceRegistry,
} from '@iconsome/weave'
import type { LayerOffset } from './arrange.ts'
import {
  addLayer,
  collectLayerIds,
  composeLayerMatrices,
  CompositionEditor,
  createEmptyComposition,
  createGroupLayer,
  findLayer,
  layerLocalMatrix,
  removeLayer,
  updateLayer,
} from '@iconsome/weave'
import { booleanCompositionLayers } from './boolean.ts'
import { DEFAULT_COMPOSITION_NAME, normalizeCompositionName } from './file.ts'
import { outlineCompositionLayers } from './outline.ts'

export type ReorderDirection = 'up' | 'down' | 'top' | 'bottom'

export interface ComposeStateOptions {
  document?: CompositionDocument
  width?: number
  height?: number
}

export interface AddIconOptions {
  id?: string
  name?: string
  x?: number
  y?: number
  scale?: number
  rotation?: number
}

export interface SelectOptions {
  /** Toggle the layer in the current selection instead of replacing it. */
  additive?: boolean
}

export interface LayerPropertiesPatch {
  name?: string
  visible?: boolean
  locked?: boolean
  opacity?: number
}

/**
 * Editable composition state for the compose app: wraps the weave undoable editor with
 * selection and convenience transform operations. DOM free, usable from tests.
 */
export class ComposeState {
  readonly editor: CompositionEditor
  private selected: string | null = null
  private selectedSet = new Set<string>()
  private compositionName = DEFAULT_COMPOSITION_NAME
  private readonly listeners = new Set<() => void>()

  constructor(options: ComposeStateOptions = {}) {
    const document = options.document ?? createEmptyComposition({
      width: options.width ?? 48,
      height: options.height ?? 48,
    })
    this.editor = new CompositionEditor(document)
  }

  get document(): CompositionDocument {
    return this.editor.document
  }

  get name(): string {
    return this.compositionName
  }

  setName(name: string): boolean {
    if (this.compositionName === name)
      return false
    this.compositionName = name
    this.emit()
    return true
  }

  load(document: CompositionDocument, name?: string): void {
    this.editor.reset(document)
    if (name !== undefined)
      this.compositionName = normalizeCompositionName(name)
    this.selected = null
    this.selectedSet.clear()
    this.emit()
  }

  get selectedId(): string | null {
    return this.selected
  }

  /** IDs of every selected layer (in selection order). */
  get selectedIds(): string[] {
    return [...this.selectedSet]
  }

  get selectedLayer(): Layer | null {
    if (!this.selected)
      return null
    return findLayer(this.document, this.selected) ?? null
  }

  get selectedLayers(): Layer[] {
    const layers: Layer[] = []
    for (const id of this.selectedSet) {
      const layer = findLayer(this.document, id)
      if (layer)
        layers.push(layer)
    }
    return layers
  }

  isSelected(layerId: string): boolean {
    return this.selectedSet.has(layerId)
  }

  get canUndo(): boolean {
    return this.editor.canUndo
  }

  get canRedo(): boolean {
    return this.editor.canRedo
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  select(layerId: string | null, options: SelectOptions = {}): boolean {
    const valid = layerId !== null && Boolean(findLayer(this.document, layerId))
    if (options.additive) {
      if (!valid || layerId === null)
        return false
      if (this.selectedSet.has(layerId)) {
        this.selectedSet.delete(layerId)
        if (this.selected === layerId)
          this.selected = this.lastSelectedId()
      }
      else {
        this.selectedSet.add(layerId)
        this.selected = layerId
      }
      this.emit()
      return true
    }
    const next = valid
      ? layerId
      : null
    if (next === null && this.selected === null && this.selectedSet.size === 0)
      return false
    if (next !== null && this.selected === next && this.selectedSet.size === 1)
      return false
    this.selectedSet.clear()
    if (next !== null)
      this.selectedSet.add(next)
    this.selected = next
    this.emit()
    return true
  }

  addIcon(reference: string, options: AddIconOptions = {}): string {
    const id = options.id ?? nextLayerId(this.document, 'icon')
    const scale = options.scale ?? 1
    this.editor.addIconLayer(reference, {
      id,
      name: options.name,
      transform: {
        x: options.x ?? 0,
        y: options.y ?? 0,
        scaleX: scale,
        scaleY: scale,
        rotation: options.rotation ?? 0,
      },
    })
    this.selected = id
    this.selectedSet = new Set([id])
    this.emit()
    return id
  }

  isLayerLocked(layerId: string): boolean {
    return Boolean(findLayer(this.document, layerId)?.locked)
  }

  /** Updates basic layer properties (name/visible/locked/opacity) with validation. */
  updateLayerProperties(layerId: string, patch: LayerPropertiesPatch): boolean {
    const layer = findLayer(this.document, layerId)
    if (!layer)
      return false
    const update: Record<string, unknown> = {}
    if (patch.name !== undefined) {
      const name = patch.name.trim()
      if (!name)
        return false
      if (name !== layer.name)
        update.name = name
    }
    if (patch.visible !== undefined) {
      if (typeof patch.visible !== 'boolean')
        return false
      if (patch.visible !== layer.visible)
        update.visible = patch.visible
    }
    if (patch.locked !== undefined) {
      if (typeof patch.locked !== 'boolean')
        return false
      if (patch.locked !== layer.locked)
        update.locked = patch.locked
    }
    if (patch.opacity !== undefined) {
      if (typeof patch.opacity !== 'number' || !Number.isFinite(patch.opacity) || patch.opacity < 0 || patch.opacity > 1)
        return false
      if (patch.opacity !== layer.opacity)
        update.opacity = patch.opacity
    }
    if (Object.keys(update).length === 0)
      return false
    this.editor.updateLayer(layerId, update)
    this.emit()
    return true
  }

  updateSelectedLayerProperties(patch: LayerPropertiesPatch): boolean {
    if (!this.selected)
      return false
    return this.updateLayerProperties(this.selected, patch)
  }

  updateSelectedTransform(patch: Partial<LayerTransform>): boolean {
    const layer = this.selectedLayer
    if (!layer || layer.locked)
      return false
    for (const value of Object.values(patch)) {
      if (typeof value !== 'number' || !Number.isFinite(value))
        return false
    }
    this.editor.setLayerTransform(layer.id, patch)
    this.emit()
    return true
  }

  moveSelectedBy(dx: number, dy: number): boolean {
    if (!Number.isFinite(dx) || !Number.isFinite(dy))
      return false
    if (this.selectedSet.size === 0)
      return false
    return this.applyLayerOffsets(this.selectedIds.map(id => ({
      id,
      dx,
      dy,
    })))
  }

  /** Applies multiple layer translations as a single undoable edit. */
  applyLayerOffsets(offsets: LayerOffset[]): boolean {
    const byId = new Map<string, { dx: number, dy: number }>()
    for (const offset of offsets) {
      if (!Number.isFinite(offset.dx) || !Number.isFinite(offset.dy))
        return false
      if (offset.dx === 0 && offset.dy === 0)
        continue
      const existing = byId.get(offset.id)
      byId.set(offset.id, {
        dx: (existing?.dx ?? 0) + offset.dx,
        dy: (existing?.dy ?? 0) + offset.dy,
      })
    }
    if (byId.size === 0)
      return false
    let next = this.document
    let changed = false
    for (const [layerId, offset] of byId) {
      const layer = findLayer(next, layerId)
      if (!layer)
        return false
      if (layer.locked)
        continue
      next = updateLayer(next, layerId, {
        transform: {
          x: layer.transform.x + offset.dx,
          y: layer.transform.y + offset.dy,
        },
      })
      changed = true
    }
    if (!changed)
      return false
    this.editor.applyDocument(next)
    this.emit()
    return true
  }

  rotateSelectedBy(delta: number): boolean {
    if (!Number.isFinite(delta))
      return false
    return this.updateSelectedLayers(layer => ({
      rotation: layer.transform.rotation + delta,
    }))
  }

  scaleSelectedBy(factor: number): boolean {
    if (!Number.isFinite(factor) || factor === 0)
      return false
    return this.updateSelectedLayers(layer => ({
      scaleX: layer.transform.scaleX * factor,
      scaleY: layer.transform.scaleY * factor,
    }))
  }

  flipSelected(axis: 'horizontal' | 'vertical'): boolean {
    return this.updateSelectedLayers(layer => axis === 'horizontal'
      ? { scaleX: -layer.transform.scaleX }
      : { scaleY: -layer.transform.scaleY })
  }

  deleteSelected(): boolean {
    if (this.selectedSet.size === 0)
      return false
    let next = this.document
    let removed = false
    for (const layerId of this.selectedIds) {
      const layer = findLayer(next, layerId)
      if (!layer || layer.locked)
        continue
      next = removeLayer(next, layerId)
      removed = true
    }
    if (!removed)
      return false
    this.editor.applyDocument(next)
    const remaining = new Set<string>()
    for (const id of this.selectedIds) {
      if (findLayer(next, id))
        remaining.add(id)
    }
    this.selectedSet = remaining
    this.selected = this.lastSelectedId()
    this.emit()
    return true
  }

  duplicateSelected(): string | null {
    if (this.selectedSet.size === 0)
      return null
    let next = this.document
    const clonedIds: string[] = []
    for (const layerId of this.selectedIds) {
      const entry = findEntryIn(next, layerId)
      if (!entry || entry.layer.locked)
        continue
      const taken = collectLayerIds(next)
      const clone = cloneLayer(entry.layer, taken)
      clone.name = `${entry.layer.name} copy`
      clone.transform = {
        ...clone.transform,
        x: clone.transform.x + 2,
        y: clone.transform.y + 2,
      }
      next = addLayer(next, clone, entry.parentId === null
        ? { index: entry.index + 1 }
        : { parentId: entry.parentId, index: entry.index + 1 })
      clonedIds.push(clone.id)
    }
    if (clonedIds.length === 0)
      return null
    this.editor.applyDocument(next)
    this.selectedSet = new Set(clonedIds)
    this.selected = clonedIds[clonedIds.length - 1] ?? null
    this.emit()
    return clonedIds[clonedIds.length - 1] ?? null
  }

  reorderSelected(direction: ReorderDirection): boolean {
    if (!this.selected)
      return false
    const entry = findEntryIn(this.document, this.selected)
    if (!entry || entry.layer.locked)
      return false
    const targetIndex = reorderTargetIndex(entry.index, entry.siblings.length, direction)
    if (targetIndex === null)
      return false
    this.editor.moveLayer(this.selected, {
      parentId: entry.parentId,
      index: targetIndex,
    })
    this.emit()
    return true
  }

  canReorderSelected(direction: ReorderDirection): boolean {
    if (!this.selected)
      return false
    const entry = findEntryIn(this.document, this.selected)
    if (!entry || entry.layer.locked)
      return false
    return reorderTargetIndex(entry.index, entry.siblings.length, direction) !== null
  }

  /** Groups 2+ selected sibling layers into a new group layer as one undoable step. */
  groupSelected(): string | null {
    const ids = this.selectedIds
    if (ids.length < 2)
      return null
    const entries = ids.map(id => findEntryIn(this.document, id))
    if (entries.includes(null))
      return null
    const first = entries[0]!
    if (entries.some(entry => entry!.parentId !== first.parentId || entry!.layer.locked))
      return null
    const selectedSet = new Set(ids)
    const siblings = first.siblings
    const firstIndex = Math.min(...entries.map(entry => entry!.index))
    const ordered = siblings.filter(layer => selectedSet.has(layer.id))
    const remaining = siblings.filter(layer => !selectedSet.has(layer.id))
    const insertIndex = siblings
      .slice(0, firstIndex)
      .filter(layer => !selectedSet.has(layer.id))
      .length
    const groupId = nextLayerIdFromSet(new Set(collectLayerIds(this.document)), 'group')
    const group = createGroupLayer({
      id: groupId,
      name: `分组 ${groupId}`,
      children: ordered,
    })
    const newSiblings = [
      ...remaining.slice(0, insertIndex),
      group,
      ...remaining.slice(insertIndex),
    ]
    const next = replaceSiblingList(this.document, first.parentId, newSiblings)
    this.editor.applyDocument(next)
    this.selected = groupId
    this.selectedSet = new Set([groupId])
    this.emit()
    return groupId
  }

  /** Dissolves the selected group, baking its transform into direct children. */
  ungroupSelected(): boolean {
    if (!this.selected)
      return false
    const entry = findEntryIn(this.document, this.selected)
    if (!entry || entry.layer.type !== 'group' || entry.layer.locked)
      return false
    const group = entry.layer
    const children = group.children.map(child => ({
      ...child,
      transform: bakeTransform(group.transform, child.transform),
    }))
    const siblings = [
      ...entry.siblings.slice(0, entry.index),
      ...children,
      ...entry.siblings.slice(entry.index + 1),
    ]
    const next = replaceSiblingList(this.document, entry.parentId, siblings)
    this.editor.applyDocument(next)
    this.selectedSet = new Set(children.map(child => child.id))
    this.selected = children[children.length - 1]?.id ?? null
    this.emit()
    return true
  }

  /** Applies a weave boolean operation to 2+ selected layers, replacing them with a path layer. */
  booleanSelected(operation: BooleanOperation, registry: NamespaceRegistry): string | null {
    if (this.selectedLayers.some(layer => layer.locked))
      return null
    const result = booleanCompositionLayers(this.document, this.selectedIds, registry, operation)
    if (!result)
      return null
    this.editor.applyDocument(result.document)
    this.selected = result.layerId
    this.selectedSet = new Set([result.layerId])
    this.emit()
    return result.layerId
  }

  /** Expands stroked paths of selected icon / inline layers into filled contour inline layers. */
  outlineSelected(registry: NamespaceRegistry): string[] | null {
    if (this.selectedLayers.some(layer => layer.locked))
      return null
    const result = outlineCompositionLayers(this.document, this.selectedIds, registry)
    if (!result)
      return null
    this.editor.applyDocument(result.document)
    this.selectedSet = new Set(result.layerIds)
    this.selected = result.layerIds[result.layerIds.length - 1] ?? null
    this.emit()
    return result.layerIds
  }

  setCanvasSize(width: number, height: number): boolean {
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0)
      return false
    this.editor.setCanvas(width, height)
    this.emit()
    return true
  }

  undo(): boolean {
    if (!this.editor.undo())
      return false
    this.pruneSelection()
    this.emit()
    return true
  }

  redo(): boolean {
    if (!this.editor.redo())
      return false
    this.pruneSelection()
    this.emit()
    return true
  }

  private updateSelectedLayers(patch: (layer: Layer) => Partial<LayerTransform>): boolean {
    if (this.selectedSet.size === 0)
      return false
    let next = this.document
    let changed = false
    for (const layerId of this.selectedIds) {
      const layer = findLayer(next, layerId)
      if (!layer || layer.locked)
        continue
      next = updateLayer(next, layerId, {
        transform: patch(layer),
      })
      changed = true
    }
    if (!changed)
      return false
    this.editor.applyDocument(next)
    this.emit()
    return true
  }

  private pruneSelection(): void {
    const next = new Set<string>()
    for (const id of this.selectedSet) {
      if (findLayer(this.document, id))
        next.add(id)
    }
    this.selectedSet = next
    if (this.selected && !next.has(this.selected))
      this.selected = this.lastSelectedId()
  }

  private lastSelectedId(): string | null {
    let last: string | null = null
    for (const id of this.selectedSet)
      last = id
    return last
  }

  private emit(): void {
    for (const listener of this.listeners)
      listener()
  }
}

interface LayerEntry {
  layer: Layer
  parentId: string | null
  siblings: Layer[]
  index: number
}

function reorderTargetIndex(index: number, length: number, direction: ReorderDirection): number | null {
  const lastIndex = length - 1
  switch (direction) {
    case 'up':
      return index >= lastIndex
        ? null
        : index + 1
    case 'down':
      return index <= 0
        ? null
        : index - 1
    case 'top':
      return index >= lastIndex
        ? null
        : lastIndex
    case 'bottom':
      return index <= 0
        ? null
        : 0
  }
}

function findEntryIn(doc: CompositionDocument, layerId: string): LayerEntry | null {
  const visit = (layers: Layer[], parentId: string | null): LayerEntry | null => {
    for (let index = 0; index < layers.length; index++) {
      const layer = layers[index]!
      if (layer.id === layerId) {
        return {
          layer,
          parentId,
          siblings: layers,
          index,
        }
      }
      if (layer.type === 'group') {
        const nested = visit(layer.children, layer.id)
        if (nested)
          return nested
      }
    }
    return null
  }
  return visit(doc.layers, null)
}

function replaceSiblingList(
  doc: CompositionDocument,
  parentId: string | null,
  siblings: Layer[],
): CompositionDocument {
  if (parentId === null)
    return { ...doc, layers: siblings }
  const visit = (layers: Layer[]): Layer[] => layers.map((layer) => {
    if (layer.type !== 'group')
      return layer
    if (layer.id === parentId)
      return { ...layer, children: siblings }
    const children = visit(layer.children)
    return children === layer.children
      ? layer
      : { ...layer, children }
  })
  return {
    ...doc,
    layers: visit(doc.layers),
  }
}

function cloneLayer(layer: Layer, taken: Set<string>): Layer {
  const id = nextLayerIdFromSet(taken, layer.type === 'icon'
    ? 'icon'
    : layer.type)
  if (layer.type === 'group') {
    const children = (layer as GroupLayer).children.map(child => cloneLayer(child, taken))
    return {
      ...layer,
      id,
      transform: { ...layer.transform },
      children,
    }
  }
  return {
    ...layer,
    id,
    transform: { ...layer.transform },
  }
}

function bakeTransform(parent: LayerTransform, child: LayerTransform): LayerTransform {
  const matrix = composeLayerMatrices(layerLocalMatrix(parent), layerLocalMatrix(child))
  return decomposeTransform(matrix)
}

function decomposeTransform(matrix: Matrix): LayerTransform {
  const [a, b, c, d, e, f] = matrix
  const scaleX = Math.hypot(a, b)
  if (scaleX < 1e-9) {
    return {
      x: round6(e),
      y: round6(f),
      scaleX: 0,
      scaleY: 0,
      rotation: 0,
      pivotX: 0,
      pivotY: 0,
    }
  }
  const determinant = a * d - b * c
  return {
    x: round6(e),
    y: round6(f),
    scaleX: round6(scaleX),
    scaleY: round6(determinant / scaleX),
    rotation: round6(Math.atan2(b, a) * 180 / Math.PI),
    pivotX: 0,
    pivotY: 0,
  }
}

function round6(value: number): number {
  const rounded = Math.round(value * 1e6) / 1e6
  return Object.is(rounded, -0)
    ? 0
    : rounded
}

function nextLayerId(document: CompositionDocument, prefix: string): string {
  return nextLayerIdFromSet(new Set(collectLayerIds(document)), prefix)
}

function nextLayerIdFromSet(taken: Set<string>, prefix: string): string {
  let index = 1
  while (taken.has(`${prefix}-${index}`))
    index++
  const id = `${prefix}-${index}`
  taken.add(id)
  return id
}
