import type { CompositionDocument, NamespaceRegistry } from '@iconsome/weave'
import type { ExportPixelSize, ExportSizePreset } from './file.ts'
import { synthesizeComposition } from '@iconsome/weave'
import { computeExportRasterSize, exportCompositionSvg } from './file.ts'

export type PngExportErrorCode = 'EMPTY_COMPOSITION' | 'CANVAS_UNAVAILABLE' | 'RASTERIZE_FAILED' | 'ENCODE_FAILED'

export class PngExportError extends Error {
  readonly code: PngExportErrorCode

  constructor(code: PngExportErrorCode, message: string) {
    super(message)
    this.name = 'PngExportError'
    this.code = code
  }
}

export interface PngExportOptions {
  sizePreset?: ExportSizePreset
}

export interface CompositionPngSource {
  svg: string
  pixelSize: ExportPixelSize
}

/** Builds the SVG source and target pixel size for PNG export; rejects empty compositions. */
export function buildCompositionPngSource(
  composition: CompositionDocument,
  registry: NamespaceRegistry,
  options: PngExportOptions = {},
): CompositionPngSource {
  const { body, width, height } = synthesizeComposition(composition, registry)
  if (!body.trim())
    throw new PngExportError('EMPTY_COMPOSITION', '画布为空，无法导出 PNG')
  const sizePreset = options.sizePreset ?? 'original'
  return {
    svg: exportCompositionSvg(composition, registry, { sizePreset }),
    pixelSize: computeExportRasterSize(width, height, sizePreset),
  }
}

export async function exportCompositionPng(
  composition: CompositionDocument,
  registry: NamespaceRegistry,
  options: PngExportOptions = {},
): Promise<{ blob: Blob, pixelSize: ExportPixelSize }> {
  const { svg, pixelSize } = buildCompositionPngSource(composition, registry, options)
  const blob = await rasterizeSvgToPngBlob(svg, pixelSize)
  return { blob, pixelSize }
}

export async function rasterizeSvgToPngBlob(svg: string, pixelSize: ExportPixelSize): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function')
    throw new PngExportError('CANVAS_UNAVAILABLE', '当前环境不支持 PNG 光栅化')

  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const image = await loadImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = pixelSize.width
    canvas.height = pixelSize.height
    const context = canvas.getContext('2d')
    if (!context)
      throw new PngExportError('CANVAS_UNAVAILABLE', '当前环境不支持 2D 画布')
    context.drawImage(image, 0, 0, pixelSize.width, pixelSize.height)
    return await canvasToPngBlob(canvas)
  }
  finally {
    URL.revokeObjectURL(url)
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new PngExportError('RASTERIZE_FAILED', 'SVG 光栅化失败'))
    image.src = url
  })
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob)
        resolve(blob)
      else
        reject(new PngExportError('ENCODE_FAILED', 'PNG 编码失败'))
    }, 'image/png')
  })
}
