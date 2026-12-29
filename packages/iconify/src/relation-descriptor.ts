import type { PreviewNamespace } from './preview.ts'
import type { RelationIndex, RelationKeywordMetadata } from './relation-types.ts'
import { flattenPathToPolygonShape, pointInPolygonShape } from '@iconsome/svg'
import { encodeVisualRows, RELATION_GRID_SIZE } from './relation-visual.ts'

/** Rasterizes a canonical icon body into a compact 16×16 occupancy grid. */
export function computeVisualDescriptorRows(body: string, width: number, height: number): Uint16Array {
  const shapes = []
  for (const match of body.matchAll(/<path\s[^>]*\bd="([^"]*)"/g)) {
    const d = match[1] ?? ''
    if (d.trim() === '')
      continue
    try {
      const shape = flattenPathToPolygonShape(d, { curveSteps: 4 })
      if (shape.length > 0)
        shapes.push(shape)
    }
    catch {
      // Skip malformed path fragments; canonical sources should parse.
    }
  }
  const rows = new Uint16Array(RELATION_GRID_SIZE)
  if (shapes.length === 0 || width <= 0 || height <= 0)
    return rows
  for (let row = 0; row < RELATION_GRID_SIZE; row++) {
    const y = ((row + 0.5) / RELATION_GRID_SIZE) * height
    let mask = 0
    for (let column = 0; column < RELATION_GRID_SIZE; column++) {
      const x = ((column + 0.5) / RELATION_GRID_SIZE) * width
      if (shapes.some(shape => pointInPolygonShape(shape, { x, y })))
        mask |= 1 << column
    }
    rows[row] = mask
  }
  return rows
}

export function computeVisualDescriptor(body: string, width: number, height: number): string {
  return encodeVisualRows(computeVisualDescriptorRows(body, width, height))
}

export function buildRelationIndex(
  prefix: string,
  preview: Pick<PreviewNamespace, 'icons' | 'aliases'>,
  metadata: RelationKeywordMetadata | null = null,
): RelationIndex {
  const glyphs: RelationIndex['glyphs'] = {}
  for (const icon of preview.icons) {
    glyphs[icon.name] = {
      keywords: metadata?.keywords[icon.name] ?? [],
      visual: computeVisualDescriptor(icon.body, icon.width, icon.height),
    }
  }
  const aliases = Object.fromEntries(preview.aliases.map(alias => [alias.name, alias.parent]))
  return {
    format: 'iconsome-relation-index',
    formatVersion: 1,
    prefix,
    glyphs,
    ...(Object.keys(aliases).length > 0
      ? { aliases }
      : {}),
  }
}
