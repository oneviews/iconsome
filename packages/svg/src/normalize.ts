import type { SvgSerializeOptions } from './serialize.ts'
import type { SvgAttribute, SvgDocument, SvgElement, SvgNode } from './types.ts'
import { parseSvg } from './parse.ts'
import { serializeSvg } from './serialize.ts'
import { isSvgElement } from './types.ts'

export interface SvgNormalizeOptions {
  /** Sort attributes alphabetically by name. Defaults to `false` (keep attribute order). */
  sortAttributes?: boolean
  /** Remove comment nodes. Defaults to `false`. */
  removeComments?: boolean
  /** Remove whitespace-only text nodes. Defaults to `false`. */
  removeWhitespace?: boolean
  /** `true` ensures the canonical XML declaration, `false` removes it. Defaults to `preserve`. */
  xmlDeclaration?: 'preserve' | boolean
  /** Ensure the root element declares `xmlns="http://www.w3.org/2000/svg"`. Defaults to `false`. */
  ensureSvgNamespace?: boolean
  /** Formatting options passed to `serializeSvg` by `normalizeSvgText`. */
  format?: SvgSerializeOptions
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const XML_DECLARATION_DATA = 'version="1.0" encoding="UTF-8"'

export function normalizeSvg(doc: SvgDocument, options: SvgNormalizeOptions = {}): SvgDocument {
  const children: SvgNode[] = []
  for (const child of doc.children) {
    const normalized = normalizeNode(child, options)
    if (normalized)
      children.push(normalized)
  }

  if (options.xmlDeclaration !== undefined && options.xmlDeclaration !== 'preserve') {
    for (let i = children.length - 1; i >= 0; i--) {
      const node = children[i]
      if (node?.type === 'instruction' && node.target === 'xml')
        children.splice(i, 1)
    }
    if (options.xmlDeclaration)
      children.unshift({ type: 'instruction', target: 'xml', data: XML_DECLARATION_DATA })
  }

  if (options.ensureSvgNamespace) {
    const root = children.find(isSvgElement)
    if (root && !root.attributes.some(attr => attr.name === 'xmlns')) {
      const attributes: SvgAttribute[] = [
        { name: 'xmlns', value: SVG_NAMESPACE, quote: '"' },
        ...root.attributes,
      ]
      if (options.sortAttributes)
        attributes.sort(compareAttributes)
      const index = children.indexOf(root)
      const updated: SvgElement = { ...root, attributes }
      children[index] = updated
    }
  }

  return { type: 'document', children }
}

export function normalizeSvgText(source: string, options: SvgNormalizeOptions = {}): string {
  const normalized = normalizeSvg(parseSvg(source), options)
  return serializeSvg(normalized, options.format)
}

function normalizeNode(node: SvgNode, options: SvgNormalizeOptions): SvgNode | null {
  switch (node.type) {
    case 'element': {
      const attributes: SvgAttribute[] = options.sortAttributes
        ? [...node.attributes].sort(compareAttributes)
        : node.attributes.map(attr => ({ ...attr }))
      const children: SvgNode[] = []
      for (const child of node.children) {
        const normalized = normalizeNode(child, options)
        if (normalized)
          children.push(normalized)
      }
      return { ...node, attributes, children }
    }
    case 'text':
      return options.removeWhitespace && node.value.trim() === ''
        ? null
        : { ...node }
    case 'comment':
      return options.removeComments
        ? null
        : { ...node }
    case 'cdata':
      return { ...node }
    case 'doctype':
      return { ...node }
    case 'instruction':
      return { ...node }
  }
}

function compareAttributes(a: SvgAttribute, b: SvgAttribute): number {
  if (a.name === b.name)
    return 0
  return a.name < b.name
    ? -1
    : 1
}
