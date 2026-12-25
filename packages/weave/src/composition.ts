import type { Matrix } from '@iconsome/svg'
import {
  identityMatrix,
  multiplyMatrices,
  rotateMatrix,
  scaleMatrix,
  translateMatrix,
} from '@iconsome/svg'
import { parseIconReference, WeaveReferenceError } from './reference.ts'

export const COMPOSITION_SCHEMA_VERSION = 1 as const

export interface LayerTransform {
  /** Translation in parent coordinates. */
  x: number
  y: number
  scaleX: number
  scaleY: number
  /** Rotation in degrees (clockwise in SVG coordinate space). */
  rotation: number
  /** Rotation / scale pivot in the layer's local coordinates. */
  pivotX: number
  pivotY: number
}

export const IDENTITY_LAYER_TRANSFORM: Readonly<LayerTransform> = Object.freeze({
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  pivotX: 0,
  pivotY: 0,
})

interface BaseLayer {
  id: string
  name: string
  visible: boolean
  locked: boolean
  opacity: number
  transform: LayerTransform
}

export interface IconLayer extends BaseLayer {
  type: 'icon'
  /** Normalized `prefix:name` reference. */
  reference: string
}

export interface InlineLayer extends BaseLayer {
  type: 'inline'
  /** Normalized SVG fragment body rendered in the layer's local coordinate space. */
  body: string
  width: number
  height: number
}

export interface GroupLayer extends BaseLayer {
  type: 'group'
  children: Layer[]
}

export type Layer = IconLayer | InlineLayer | GroupLayer

export interface CompositionDocument {
  version: typeof COMPOSITION_SCHEMA_VERSION
  /** Canvas width in user units. */
  width: number
  /** Canvas height in user units. */
  height: number
  /**
   * Root layers in paint order: first layer is at the bottom,
   * last layer is on top.
   */
  layers: Layer[]
}

export type CompositionErrorCode
  = | 'invalid-composition'
    | 'unsupported-version'
    | 'invalid-layer'
    | 'invalid-transform'
    | 'invalid-reference'
    | 'duplicate-layer-id'
    | 'layer-not-found'
    | 'invalid-parent'
    | 'invalid-index'

export class CompositionError extends Error {
  readonly code: CompositionErrorCode

  constructor(code: CompositionErrorCode, message: string) {
    super(message)
    this.name = 'CompositionError'
    this.code = code
  }
}

export interface IconLayerInput {
  id: string
  reference: string
  name?: string
  visible?: boolean
  locked?: boolean
  opacity?: number
  transform?: Partial<LayerTransform>
}

export interface InlineLayerInput {
  id: string
  body: string
  width: number
  height: number
  name?: string
  visible?: boolean
  locked?: boolean
  opacity?: number
  transform?: Partial<LayerTransform>
}

export interface GroupLayerInput {
  id: string
  children?: Layer[]
  name?: string
  visible?: boolean
  locked?: boolean
  opacity?: number
  transform?: Partial<LayerTransform>
}

export interface AddLayerOptions {
  /** Parent group id; omitted means root level. */
  parentId?: string
  /** Insertion index within the parent's children; omitted appends. */
  index?: number
}

export interface MoveLayerOptions {
  /** Target parent group id; `null` moves to root, omitted keeps the current parent. */
  parentId?: string | null
  /** Target index within the new parent; omitted appends. */
  index?: number
}

export interface LayerPatch {
  name?: string
  visible?: boolean
  locked?: boolean
  opacity?: number
  transform?: Partial<LayerTransform>
  reference?: string
  body?: string
  width?: number
  height?: number
}

export interface AddIconLayerOptions {
  id?: string
  name?: string
  visible?: boolean
  locked?: boolean
  opacity?: number
  transform?: Partial<LayerTransform>
  parentId?: string
  index?: number
}

export function createEmptyComposition(options: { width?: number, height?: number } = {}): CompositionDocument {
  return {
    version: COMPOSITION_SCHEMA_VERSION,
    width: requirePositiveNumber(options.width ?? 24, 'width'),
    height: requirePositiveNumber(options.height ?? 24, 'height'),
    layers: [],
  }
}

export function normalizeLayerTransform(input: Partial<LayerTransform> | undefined): LayerTransform {
  if (input !== undefined && !isRecord(input))
    throw new CompositionError('invalid-transform', '图层变换必须是对象')
  const record = input ?? {}
  const transform: LayerTransform = {
    x: readNumber(record.x, 0, 'x'),
    y: readNumber(record.y, 0, 'y'),
    scaleX: readNumber(record.scaleX, 1, 'scaleX'),
    scaleY: readNumber(record.scaleY, 1, 'scaleY'),
    rotation: readNumber(record.rotation, 0, 'rotation'),
    pivotX: readNumber(record.pivotX, 0, 'pivotX'),
    pivotY: readNumber(record.pivotY, 0, 'pivotY'),
  }
  return transform
}

/** Local matrix for a layer transform: translate(x, y) · pivot · rotate · scale · -pivot. */
export function layerLocalMatrix(transform: Partial<LayerTransform> | undefined): Matrix {
  const t = normalizeLayerTransform(transform)
  let matrix = translateMatrix(t.x, t.y)
  if (t.pivotX !== 0 || t.pivotY !== 0)
    matrix = multiplyMatrices(matrix, translateMatrix(t.pivotX, t.pivotY))
  if (t.rotation !== 0)
    matrix = multiplyMatrices(matrix, rotateMatrix(t.rotation))
  if (t.scaleX !== 1 || t.scaleY !== 1)
    matrix = multiplyMatrices(matrix, scaleMatrix(t.scaleX, t.scaleY))
  if (t.pivotX !== 0 || t.pivotY !== 0)
    matrix = multiplyMatrices(matrix, translateMatrix(-t.pivotX, -t.pivotY))
  return matrix
}

/** Composes a parent transform with a child transform (`parent * child`). */
export function composeLayerMatrices(parent: Matrix, child: Matrix): Matrix {
  return multiplyMatrices(parent, child)
}

/** World matrix for every layer in the document, keyed by layer id. */
export function computeLayerWorldMatrices(doc: CompositionDocument): Map<string, Matrix> {
  const result = new Map<string, Matrix>()
  const visit = (layers: Layer[], parentMatrix: Matrix): void => {
    for (const layer of layers) {
      const world = composeLayerMatrices(parentMatrix, layerLocalMatrix(layer.transform))
      result.set(layer.id, world)
      if (layer.type === 'group')
        visit(layer.children, world)
    }
  }
  visit(doc.layers, identityMatrix())
  return result
}

export function layerWorldMatrix(doc: CompositionDocument, layerId: string): Matrix {
  const matrix = computeLayerWorldMatrices(doc).get(layerId)
  if (!matrix)
    throw new CompositionError('layer-not-found', `未找到图层 "${layerId}"`)
  return matrix
}

export function createIconLayer(input: IconLayerInput): IconLayer {
  return canonicalizeLayer({
    type: 'icon',
    id: input.id,
    name: input.name ?? input.id,
    visible: input.visible ?? true,
    locked: input.locked ?? false,
    opacity: input.opacity ?? 1,
    transform: input.transform,
    reference: input.reference,
  }, new Set(), 'layer') as IconLayer
}

export function createInlineLayer(input: InlineLayerInput): InlineLayer {
  return canonicalizeLayer({
    type: 'inline',
    id: input.id,
    name: input.name ?? input.id,
    visible: input.visible ?? true,
    locked: input.locked ?? false,
    opacity: input.opacity ?? 1,
    transform: input.transform,
    body: input.body,
    width: input.width,
    height: input.height,
  }, new Set(), 'layer') as InlineLayer
}

export function createGroupLayer(input: GroupLayerInput): GroupLayer {
  return canonicalizeLayer({
    type: 'group',
    id: input.id,
    name: input.name ?? input.id,
    visible: input.visible ?? true,
    locked: input.locked ?? false,
    opacity: input.opacity ?? 1,
    transform: input.transform,
    children: input.children ?? [],
  }, new Set(), 'layer') as GroupLayer
}

/** Generates a deterministic, document-unique layer id such as `icon-1`. */
export function generateLayerId(doc: CompositionDocument, prefix = 'layer'): string {
  const ids = collectLayerIds(doc)
  let index = 1
  while (ids.has(`${prefix}-${index}`))
    index++
  return `${prefix}-${index}`
}

export function collectLayerIds(doc: CompositionDocument): Set<string> {
  const ids = new Set<string>()
  const visit = (layers: Layer[]): void => {
    for (const layer of layers) {
      ids.add(layer.id)
      if (layer.type === 'group')
        visit(layer.children)
    }
  }
  visit(doc.layers)
  return ids
}

export function findLayer(doc: CompositionDocument, layerId: string): Layer | undefined {
  return findLayerEntry(doc, layerId)?.layer
}

export function addLayer(doc: CompositionDocument, layer: Layer, options: AddLayerOptions = {}): CompositionDocument {
  const normalized = normalizeLayer(layer)
  const existingIds = collectLayerIds(doc)
  for (const id of collectIdsOfLayer(normalized)) {
    if (existingIds.has(id))
      throw new CompositionError('duplicate-layer-id', `图层 id "${id}" 已存在`)
  }

  if (options.parentId === undefined) {
    return {
      ...doc,
      layers: insertAt(doc.layers, normalized, options.index),
    }
  }

  const parent = findLayer(doc, options.parentId)
  if (!parent)
    throw new CompositionError('invalid-parent', `未找到父级图层 "${options.parentId}"`)
  if (parent.type !== 'group')
    throw new CompositionError('invalid-parent', `图层 "${options.parentId}" 不是分组，不能包含子图层`)

  return {
    ...doc,
    layers: replaceGroup(doc.layers, options.parentId, group => ({
      ...group,
      children: insertAt(group.children, normalized, options.index),
    })),
  }
}

export function removeLayer(doc: CompositionDocument, layerId: string): CompositionDocument {
  if (!findLayer(doc, layerId))
    throw new CompositionError('layer-not-found', `未找到图层 "${layerId}"`)
  return {
    ...doc,
    layers: removeLayerFrom(doc.layers, layerId),
  }
}

export function updateLayer(doc: CompositionDocument, layerId: string, patch: LayerPatch): CompositionDocument {
  const layer = findLayer(doc, layerId)
  if (!layer)
    throw new CompositionError('layer-not-found', `未找到图层 "${layerId}"`)
  const updated = applyLayerPatch(layer, patch)
  return {
    ...doc,
    layers: replaceLayer(doc.layers, layerId, () => updated),
  }
}

export function setLayerTransform(
  doc: CompositionDocument,
  layerId: string,
  transform: Partial<LayerTransform>,
): CompositionDocument {
  return updateLayer(doc, layerId, { transform })
}

export function moveLayer(doc: CompositionDocument, layerId: string, options: MoveLayerOptions = {}): CompositionDocument {
  const entry = findLayerEntry(doc, layerId)
  if (!entry)
    throw new CompositionError('layer-not-found', `未找到图层 "${layerId}"`)

  const layer = entry.layer
  const targetParentId = options.parentId === undefined
    ? entry.parentId
    : options.parentId

  if (targetParentId === layerId)
    throw new CompositionError('invalid-parent', `图层 "${layerId}" 不能移动到自身`)
  if (layer.type === 'group' && targetParentId !== null && collectIdsOfLayer(layer).has(targetParentId))
    throw new CompositionError('invalid-parent', `图层 "${layerId}" 不能移动到自身的子图层中`)

  if (targetParentId !== null) {
    const parent = findLayer(doc, targetParentId)
    if (!parent)
      throw new CompositionError('invalid-parent', `未找到父级图层 "${targetParentId}"`)
    if (parent.type !== 'group')
      throw new CompositionError('invalid-parent', `图层 "${targetParentId}" 不是分组，不能包含子图层`)
  }

  const withoutLayer = {
    ...doc,
    layers: removeLayerFrom(doc.layers, layerId),
  }

  if (targetParentId === null) {
    return {
      ...withoutLayer,
      layers: insertAt(withoutLayer.layers, layer, options.index),
    }
  }

  return {
    ...withoutLayer,
    layers: replaceGroup(withoutLayer.layers, targetParentId, group => ({
      ...group,
      children: insertAt(group.children, layer, options.index),
    })),
  }
}

/** Canonicalizes a composition document: fixed key order, validated values, default fill. */
export function normalizeComposition(doc: CompositionDocument): CompositionDocument {
  if (!isRecord(doc))
    throw new CompositionError('invalid-composition', '组合文档必须是对象')
  if (doc.version !== COMPOSITION_SCHEMA_VERSION)
    throw new CompositionError('unsupported-version', `不支持的组合文档版本 "${String(doc.version)}"`)
  const width = requirePositiveNumber(doc.width, 'width')
  const height = requirePositiveNumber(doc.height, 'height')
  if (!Array.isArray(doc.layers))
    throw new CompositionError('invalid-composition', '组合文档的 layers 必须是数组')

  const ids = new Set<string>()
  const layers = doc.layers.map((layer, index) => canonicalizeLayer(layer, ids, `layers[${index}]`))
  return {
    version: COMPOSITION_SCHEMA_VERSION,
    width,
    height,
    layers,
  }
}

/** Serializes a composition with a stable key order and canonical values. */
export function serializeComposition(doc: CompositionDocument, options: { pretty?: boolean } = {}): string {
  const canonical = normalizeComposition(doc)
  return options.pretty
    ? JSON.stringify(canonical, null, 2)
    : JSON.stringify(canonical)
}

export function parseComposition(input: string | unknown): CompositionDocument {
  let value: unknown = input
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    }
    catch (error) {
      throw new CompositionError('invalid-composition', `组合 JSON 解析失败：${error instanceof Error
        ? error.message
        : String(error)}`)
    }
  }
  return normalizeComposition(value as CompositionDocument)
}

/**
 * Immutable editing document with undo / redo history.
 * Every mutation produces a new document; the previous document is pushed onto the undo stack.
 */
export class CompositionEditor {
  private current: CompositionDocument
  private readonly undoStack: CompositionDocument[] = []
  private readonly redoStack: CompositionDocument[] = []

  constructor(document: CompositionDocument = createEmptyComposition()) {
    this.current = normalizeComposition(document)
  }

  get document(): CompositionDocument {
    return this.current
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  get undoDepth(): number {
    return this.undoStack.length
  }

  get redoDepth(): number {
    return this.redoStack.length
  }

  reset(document: CompositionDocument): CompositionDocument {
    this.current = normalizeComposition(document)
    this.undoStack.length = 0
    this.redoStack.length = 0
    return this.current
  }

  undo(): CompositionDocument | null {
    const previous = this.undoStack.pop()
    if (!previous)
      return null
    this.redoStack.push(this.current)
    this.current = previous
    return this.current
  }

  redo(): CompositionDocument | null {
    const next = this.redoStack.pop()
    if (!next)
      return null
    this.undoStack.push(this.current)
    this.current = next
    return this.current
  }

  setCanvas(width: number, height: number): CompositionDocument {
    return this.commit({
      ...this.current,
      width: requirePositiveNumber(width, 'width'),
      height: requirePositiveNumber(height, 'height'),
    })
  }

  addLayer(layer: Layer, options: AddLayerOptions = {}): CompositionDocument {
    return this.commit(addLayer(this.current, layer, options))
  }

  addIconLayer(reference: string, options: AddIconLayerOptions = {}): CompositionDocument {
    const id = options.id ?? generateLayerId(this.current, 'icon')
    const layer = createIconLayer({
      id,
      reference,
      name: options.name,
      visible: options.visible,
      locked: options.locked,
      opacity: options.opacity,
      transform: options.transform,
    })
    return this.commit(addLayer(this.current, layer, {
      parentId: options.parentId,
      index: options.index,
    }))
  }

  removeLayer(layerId: string): CompositionDocument {
    return this.commit(removeLayer(this.current, layerId))
  }

  updateLayer(layerId: string, patch: LayerPatch): CompositionDocument {
    return this.commit(updateLayer(this.current, layerId, patch))
  }

  setLayerTransform(layerId: string, transform: Partial<LayerTransform>): CompositionDocument {
    return this.commit(setLayerTransform(this.current, layerId, transform))
  }

  moveLayer(layerId: string, options: MoveLayerOptions = {}): CompositionDocument {
    return this.commit(moveLayer(this.current, layerId, options))
  }

  /** Applies a complete document update as a single undoable step. */
  applyDocument(next: CompositionDocument): CompositionDocument {
    return this.commit(normalizeComposition(next))
  }

  private commit(next: CompositionDocument): CompositionDocument {
    if (next === this.current)
      return this.current
    this.undoStack.push(this.current)
    this.redoStack.length = 0
    this.current = next
    return this.current
  }
}

interface LayerEntry {
  layer: Layer
  parentId: string | null
}

function findLayerEntry(doc: CompositionDocument, layerId: string): LayerEntry | undefined {
  const visit = (layers: Layer[], parentId: string | null): LayerEntry | undefined => {
    for (const layer of layers) {
      if (layer.id === layerId)
        return { layer, parentId }
      if (layer.type === 'group') {
        const nested = visit(layer.children, layer.id)
        if (nested)
          return nested
      }
    }
    return undefined
  }
  return visit(doc.layers, null)
}

function replaceLayer(
  layers: Layer[],
  layerId: string,
  updater: (layer: Layer) => Layer,
): Layer[] {
  let changed = false
  const next = layers.map((layer) => {
    if (layer.id === layerId) {
      changed = true
      return updater(layer)
    }
    if (layer.type === 'group') {
      const children = replaceLayer(layer.children, layerId, updater)
      if (children !== layer.children) {
        changed = true
        return { ...layer, children }
      }
    }
    return layer
  })
  return changed ? next : layers
}

function replaceGroup(layers: Layer[], groupId: string, updater: (group: GroupLayer) => GroupLayer): Layer[] {
  return replaceLayer(layers, groupId, layer => layer.type === 'group'
    ? updater(layer)
    : layer)
}

function removeLayerFrom(layers: Layer[], layerId: string): Layer[] {
  const next: Layer[] = []
  for (const layer of layers) {
    if (layer.id === layerId)
      continue
    if (layer.type === 'group') {
      const children = removeLayerFrom(layer.children, layerId)
      next.push(children === layer.children
        ? layer
        : { ...layer, children })
    }
    else {
      next.push(layer)
    }
  }
  return next.length === layers.length && next.every((layer, index) => layer === layers[index])
    ? layers
    : next
}

function insertAt(layers: Layer[], layer: Layer, index: number | undefined): Layer[] {
  if (index === undefined)
    return [...layers, layer]
  if (!Number.isInteger(index) || index < 0 || index > layers.length)
    throw new CompositionError('invalid-index', `插入位置 ${String(index)} 超出范围（0-${layers.length}）`)
  const next = [...layers]
  next.splice(index, 0, layer)
  return next
}

function applyLayerPatch(layer: Layer, patch: LayerPatch): Layer {
  if (typeof patch !== 'object' || patch === null || Array.isArray(patch))
    throw new CompositionError('invalid-layer', '图层 patch 必须是对象')
  const base = {
    id: layer.id,
    name: patch.name ?? layer.name,
    visible: patch.visible ?? layer.visible,
    locked: patch.locked ?? layer.locked,
    opacity: patch.opacity ?? layer.opacity,
    transform: patch.transform
      ? normalizeLayerTransform({
          ...layer.transform,
          ...patch.transform,
        })
      : layer.transform,
  }

  switch (layer.type) {
    case 'icon': {
      if (patch.body !== undefined || patch.width !== undefined || patch.height !== undefined)
        throw new CompositionError('invalid-layer', `图标图层 "${layer.id}" 不支持内联图形属性`)
      return normalizeLayer({
        ...base,
        type: 'icon',
        reference: patch.reference ?? layer.reference,
      })
    }
    case 'inline': {
      if (patch.reference !== undefined)
        throw new CompositionError('invalid-layer', `内联图层 "${layer.id}" 不支持 reference 属性`)
      return normalizeLayer({
        ...base,
        type: 'inline',
        body: patch.body ?? layer.body,
        width: patch.width ?? layer.width,
        height: patch.height ?? layer.height,
      })
    }
    case 'group': {
      if (patch.reference !== undefined || patch.body !== undefined || patch.width !== undefined || patch.height !== undefined)
        throw new CompositionError('invalid-layer', `分组图层 "${layer.id}" 不支持图标 / 内联图形属性`)
      return normalizeLayer({
        ...base,
        type: 'group',
        children: layer.children,
      })
    }
  }
}

function normalizeLayer(layer: Layer): Layer {
  const ids = new Set<string>()
  return canonicalizeLayer(layer, ids, 'layer')
}

function canonicalizeLayer(input: unknown, ids: Set<string>, path: string): Layer {
  if (!isRecord(input))
    throw new CompositionError('invalid-layer', `${path} 必须是对象`)

  const type = input.type
  if (type !== 'icon' && type !== 'inline' && type !== 'group')
    throw new CompositionError('invalid-layer', `${path} 的类型 "${String(type)}" 不合法`)

  const id = requireLayerId(input.id)
  if (ids.has(id))
    throw new CompositionError('duplicate-layer-id', `图层 id "${id}" 重复`)
  ids.add(id)

  const name = input.name === undefined
    ? id
    : requireString(input.name, `${path}.name`)
  const visible = input.visible === undefined
    ? true
    : requireBoolean(input.visible, `${path}.visible`)
  const locked = input.locked === undefined
    ? false
    : requireBoolean(input.locked, `${path}.locked`)
  const opacity = normalizeOpacity(input.opacity)
  const transform = normalizeLayerTransform(input.transform as Partial<LayerTransform> | undefined)

  if (type === 'icon') {
    return {
      type: 'icon',
      id,
      name,
      visible,
      locked,
      opacity,
      transform,
      reference: normalizeIconReference(input.reference),
    }
  }

  if (type === 'inline') {
    return {
      type: 'inline',
      id,
      name,
      visible,
      locked,
      opacity,
      transform,
      body: normalizeInlineBody(input.body),
      width: requirePositiveNumber(input.width, `${path}.width`),
      height: requirePositiveNumber(input.height, `${path}.height`),
    }
  }

  const childrenInput = input.children === undefined
    ? []
    : input.children
  if (!Array.isArray(childrenInput))
    throw new CompositionError('invalid-layer', `${path}.children 必须是数组`)
  const children = childrenInput.map((child, index) => canonicalizeLayer(child, ids, `${path}.children[${index}]`))
  return {
    type: 'group',
    id,
    name,
    visible,
    locked,
    opacity,
    transform,
    children,
  }
}

function collectIdsOfLayer(layer: Layer): Set<string> {
  const ids = new Set<string>()
  const visit = (current: Layer): void => {
    ids.add(current.id)
    if (current.type === 'group') {
      for (const child of current.children)
        visit(child)
    }
  }
  visit(layer)
  return ids
}

function normalizeIconReference(value: unknown): string {
  if (typeof value !== 'string')
    throw new CompositionError('invalid-reference', '图标图层的 reference 必须是 "prefix:name" 字符串')
  try {
    return parseIconReference(value).reference
  }
  catch (error) {
    if (error instanceof WeaveReferenceError)
      throw new CompositionError('invalid-reference', error.message)
    throw error
  }
}

function normalizeInlineBody(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '')
    throw new CompositionError('invalid-layer', '内联图层的 body 不能为空')
  return value
}

function normalizeOpacity(value: unknown): number {
  if (value === undefined)
    return 1
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)
    throw new CompositionError('invalid-layer', `图层 opacity 必须是 0 到 1 之间的数字，收到 "${String(value)}"`)
  return value === 0
    ? 0
    : value
}

function requireLayerId(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '')
    throw new CompositionError('invalid-layer', '图层 id 不能为空')
  return value
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string')
    throw new CompositionError('invalid-layer', `${label} 必须是字符串`)
  return value
}

function requireBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean')
    throw new CompositionError('invalid-layer', `${label} 必须是布尔值`)
  return value
}

function requirePositiveNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
    throw new CompositionError('invalid-composition', `${label} 必须是大于 0 的有限数字，收到 "${String(value)}"`)
  return value
}

function readNumber(value: unknown, fallback: number, label: string): number {
  if (value === undefined)
    return fallback
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new CompositionError('invalid-transform', `变换字段 "${label}" 必须是有限数字，收到 "${String(value)}"`)
  return value === 0
    ? 0
    : value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
