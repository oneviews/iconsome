import type { Matrix } from '@iconsome/svg'
import type { CompositionDocument, GroupLayer, IconLayer, InlineLayer, Layer } from './composition.ts'
import type { NamespaceRegistry, ResolvedIcon } from './reference.ts'
import { isIdentityMatrix } from '@iconsome/svg'
import { layerLocalMatrix, normalizeComposition } from './composition.ts'

export interface SynthesizeOptions {
  /** Include `data-layer-id` attributes on layer groups (useful for editor highlighting). */
  layerIds?: boolean
}

export interface SynthesizedComposition {
  /** Standalone SVG document that can be opened by browsers and design tools. */
  svg: string
  /** Inner markup of the root SVG element (suitable for Iconify-style bodies). */
  body: string
  width: number
  height: number
  /** Icons resolved while synthesizing, in paint order. */
  icons: ResolvedIcon[]
}

/**
 * Renders a composition document into a standalone SVG document.
 * Icon layers are resolved through the provided namespace registry, layer transforms are
 * composed into matrices and hidden layers are skipped.
 */
export function synthesizeComposition(
  doc: CompositionDocument,
  registry: NamespaceRegistry,
  options: SynthesizeOptions = {},
): SynthesizedComposition {
  const canonical = normalizeComposition(doc)
  const icons: ResolvedIcon[] = []
  const body = renderLayers(canonical.layers, registry, icons, options)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${formatNumber(canonical.width)}" height="${formatNumber(canonical.height)}" viewBox="0 0 ${formatNumber(canonical.width)} ${formatNumber(canonical.height)}">${body}</svg>`
  return {
    svg,
    body,
    width: canonical.width,
    height: canonical.height,
    icons,
  }
}

/** Formats a 2D affine matrix as an SVG `transform` attribute value. */
export function matrixToSvgTransform(matrix: Matrix): string {
  const [a, b, c, d, e, f] = matrix
  return `matrix(${formatNumber(a)} ${formatNumber(b)} ${formatNumber(c)} ${formatNumber(d)} ${formatNumber(e)} ${formatNumber(f)})`
}

function renderLayers(
  layers: Layer[],
  registry: NamespaceRegistry,
  icons: ResolvedIcon[],
  options: SynthesizeOptions,
): string {
  let markup = ''
  for (const layer of layers) {
    if (!layer.visible)
      continue
    markup += renderLayer(layer, registry, icons, options)
  }
  return markup
}

function renderLayer(
  layer: Layer,
  registry: NamespaceRegistry,
  icons: ResolvedIcon[],
  options: SynthesizeOptions,
): string {
  switch (layer.type) {
    case 'icon':
      return renderIconLayer(layer, registry, icons, options)
    case 'inline':
      return renderInlineLayer(layer, options)
    case 'group':
      return renderGroupLayer(layer, registry, icons, options)
  }
}

function renderIconLayer(
  layer: IconLayer,
  registry: NamespaceRegistry,
  icons: ResolvedIcon[],
  options: SynthesizeOptions,
): string {
  const icon = registry.resolve(layer.reference)
  icons.push(icon)
  let content = icon.body
  if (icon.transform)
    content = `<g transform="${icon.transform}">${content}</g>`
  if (icon.left !== 0 || icon.top !== 0)
    content = `<g transform="translate(${formatNumber(-icon.left)} ${formatNumber(-icon.top)})">${content}</g>`
  return wrapLayer(layer, content, options)
}

function renderInlineLayer(layer: InlineLayer, options: SynthesizeOptions): string {
  return wrapLayer(layer, layer.body, options)
}

function renderGroupLayer(
  layer: GroupLayer,
  registry: NamespaceRegistry,
  icons: ResolvedIcon[],
  options: SynthesizeOptions,
): string {
  const content = renderLayers(layer.children, registry, icons, options)
  return wrapLayer(layer, content, options)
}

function wrapLayer(layer: Layer, content: string, options: SynthesizeOptions): string {
  const matrix = layerLocalMatrix(layer.transform)
  const attributes: string[] = []
  if (options.layerIds)
    attributes.push(`data-layer-id="${escapeAttribute(layer.id)}"`)
  if (!isIdentityMatrix(matrix))
    attributes.push(`transform="${matrixToSvgTransform(matrix)}"`)
  if (layer.opacity < 1)
    attributes.push(`opacity="${formatNumber(layer.opacity)}"`)
  const attrText = attributes.length > 0
    ? ` ${attributes.join(' ')}`
    : ''
  return `<g${attrText}>${content}</g>`
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function formatNumber(value: number): string {
  const normalized = Object.is(value, -0)
    ? 0
    : value
  return String(Number(normalized.toFixed(4)))
}
