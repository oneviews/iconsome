import type {
  CompositionDocument,
  GroupLayer,
  Layer,
  LayerTransform,
} from '@iconsome/weave'
import {
  collectLayerIds,
  CompositionEditor,
  createEmptyComposition,
  findLayer,
} from '@iconsome/weave'
import { DEFAULT_COMPOSITION_NAME, normalizeCompositionName } from './file.ts'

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

/**
 * Editable composition state for the compose app: wraps the weave undoable editor with
 * selection and convenience transform operations. DOM free, usable from tests.
 */
export class ComposeState {
  readonly editor: CompositionEditor
  private selected: string | null = null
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
    this.emit()
  }

  get selectedId(): string | null {
    return this.selected
  }

  get selectedLayer(): Layer | null {
    if (!this.selected)
      return null
    return findLayer(this.document, this.selected) ?? null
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

  select(layerId: string | null): boolean {
    const next = layerId !== null && findLayer(this.document, layerId)
      ? layerId
      : null
    if (next === this.selected)
      return false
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
    this.emit()
    return id
  }

  updateSelectedTransform(patch: Partial<LayerTransform>): boolean {
    const layer = this.selectedLayer
    if (!layer)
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
    const layer = this.selectedLayer
    if (!layer || !Number.isFinite(dx) || !Number.isFinite(dy))
      return false
    return this.updateSelectedTransform({
      x: layer.transform.x + dx,
      y: layer.transform.y + dy,
    })
  }

  rotateSelectedBy(delta: number): boolean {
    const layer = this.selectedLayer
    if (!layer || !Number.isFinite(delta))
      return false
    return this.updateSelectedTransform({ rotation: layer.transform.rotation + delta })
  }

  scaleSelectedBy(factor: number): boolean {
    const layer = this.selectedLayer
    if (!layer || !Number.isFinite(factor) || factor === 0)
      return false
    return this.updateSelectedTransform({
      scaleX: layer.transform.scaleX * factor,
      scaleY: layer.transform.scaleY * factor,
    })
  }

  flipSelected(axis: 'horizontal' | 'vertical'): boolean {
    const layer = this.selectedLayer
    if (!layer)
      return false
    return axis === 'horizontal'
      ? this.updateSelectedTransform({ scaleX: -layer.transform.scaleX })
      : this.updateSelectedTransform({ scaleY: -layer.transform.scaleY })
  }

  deleteSelected(): boolean {
    if (!this.selected || !findLayer(this.document, this.selected))
      return false
    this.editor.removeLayer(this.selected)
    this.selected = null
    this.emit()
    return true
  }

  duplicateSelected(): string | null {
    const entry = this.selected
      ? this.findEntry(this.selected)
      : null
    if (!entry)
      return null
    const taken = collectLayerIds(this.document)
    const clone = cloneLayer(entry.layer, taken)
    clone.name = `${entry.layer.name} copy`
    clone.transform = {
      ...clone.transform,
      x: clone.transform.x + 2,
      y: clone.transform.y + 2,
    }
    const nextId = clone.id
    this.editor.addLayer(clone, entry.parentId === null
      ? { index: entry.index + 1 }
      : { parentId: entry.parentId, index: entry.index + 1 })
    this.selected = nextId
    this.emit()
    return nextId
  }

  reorderSelected(direction: ReorderDirection): boolean {
    if (!this.selected)
      return false
    const entry = this.findEntry(this.selected)
    if (!entry)
      return false
    const { siblings, index } = entry
    const lastIndex = siblings.length - 1
    let targetIndex: number
    switch (direction) {
      case 'up':
        if (index >= lastIndex)
          return false
        targetIndex = index + 1
        break
      case 'down':
        if (index <= 0)
          return false
        targetIndex = index - 1
        break
      case 'top':
        if (index >= lastIndex)
          return false
        targetIndex = lastIndex
        break
      case 'bottom':
        if (index <= 0)
          return false
        targetIndex = 0
        break
    }
    this.editor.moveLayer(this.selected, {
      parentId: entry.parentId,
      index: targetIndex,
    })
    this.emit()
    return true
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

  private pruneSelection(): void {
    if (this.selected && !findLayer(this.document, this.selected))
      this.selected = null
  }

  private emit(): void {
    for (const listener of this.listeners)
      listener()
  }

  private findEntry(layerId: string): LayerEntry | null {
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
    return visit(this.document.layers, null)
  }
}

interface LayerEntry {
  layer: Layer
  parentId: string | null
  siblings: Layer[]
  index: number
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
