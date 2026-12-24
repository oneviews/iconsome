import type { SvgAttribute, SvgDocument, SvgElement, SvgNode } from './types.ts'

export interface SvgSerializeOptions {
  /** Attribute quote style; `preserve` keeps the quote used while parsing. Defaults to `preserve`. */
  quote?: 'preserve' | 'double' | 'single'
  /** Self-closing output for empty elements; `preserve` keeps the parsed form. Defaults to `preserve`. */
  selfClosing?: 'preserve' | boolean
  /** Pretty-print with the given indentation (number of spaces or a custom string). Defaults to `false`. */
  indent?: false | number | string
  /** Line ending used when pretty-printing. Defaults to `\n`. */
  eol?: '\n' | '\r\n'
  /** Append a trailing line ending. Defaults to `false`. */
  trailingNewline?: boolean
}

interface ResolvedSerializeOptions {
  quote: 'preserve' | 'double' | 'single'
  selfClosing: 'preserve' | boolean
  indent: string | false
  eol: string
  trailingNewline: boolean
}

export function serializeSvg(doc: SvgDocument, options: SvgSerializeOptions = {}): string {
  const resolved = resolveOptions(options)
  let result: string

  if (resolved.indent === false) {
    result = doc.children.map(child => serializeInline(child, resolved)).join('')
  }
  else {
    const significant = doc.children.filter(child => !isWhitespaceText(child))
    result = significant.map(child => serializePretty(child, 0, resolved)).join(resolved.eol)
  }

  if (resolved.trailingNewline && !result.endsWith(resolved.eol))
    result += resolved.eol

  return result
}

function resolveOptions(options: SvgSerializeOptions): ResolvedSerializeOptions {
  const indentOption = options.indent ?? false
  const indent = indentOption === false
    ? false
    : typeof indentOption === 'number'
      ? ' '.repeat(Math.max(0, Math.floor(indentOption)))
      : indentOption

  return {
    quote: options.quote ?? 'preserve',
    selfClosing: options.selfClosing ?? 'preserve',
    indent,
    eol: options.eol ?? '\n',
    trailingNewline: options.trailingNewline ?? false,
  }
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/\]\]>/g, ']]&gt;')
}

function escapeAttribute(value: string, quote: '"' | '\''): string {
  const escaped = value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
  return quote === '"'
    ? escaped.replace(/"/g, '&quot;')
    : escaped.replace(/'/g, '&apos;')
}

function serializeAttribute(attr: SvgAttribute, options: ResolvedSerializeOptions): string {
  const quote: '"' | '\'' = options.quote === 'double'
    ? '"'
    : options.quote === 'single'
      ? '\''
      : (attr.quote ?? '"')
  return `${attr.name}=${quote}${escapeAttribute(attr.value, quote)}${quote}`
}

function serializeOpenTag(element: SvgElement, options: ResolvedSerializeOptions): string {
  const attrs = element.attributes
    .map(attr => ` ${serializeAttribute(attr, options)}`)
    .join('')
  return `<${element.name}${attrs}`
}

function shouldSelfClose(element: SvgElement, options: ResolvedSerializeOptions): boolean {
  if (element.children.length > 0)
    return false
  return options.selfClosing === 'preserve'
    ? element.selfClosing
    : options.selfClosing
}

function serializeInline(node: SvgNode, options: ResolvedSerializeOptions): string {
  switch (node.type) {
    case 'element': {
      const open = serializeOpenTag(node, options)
      if (shouldSelfClose(node, options))
        return `${open}/>`
      const children = node.children.map(child => serializeInline(child, options)).join('')
      return `${open}>${children}</${node.name}>`
    }
    case 'text':
      return escapeText(node.value)
    case 'comment':
      return `<!--${node.value}-->`
    case 'cdata':
      return `<![CDATA[${node.value}]]>`
    case 'doctype':
      return `<!DOCTYPE ${node.value}>`
    case 'instruction':
      return node.data
        ? `<?${node.target} ${node.data}?>`
        : `<?${node.target}?>`
  }
}

function isWhitespaceText(node: SvgNode): boolean {
  return node.type === 'text' && node.value.trim() === ''
}

function hasInlineContent(element: SvgElement): boolean {
  return element.children.some(child =>
    (child.type === 'text' && child.value.trim() !== '') || child.type === 'cdata',
  )
}

function serializePretty(node: SvgNode, depth: number, options: ResolvedSerializeOptions): string {
  const indent = options.indent === false
    ? ''
    : options.indent
  const pad = indent.repeat(depth)

  switch (node.type) {
    case 'element': {
      if (hasInlineContent(node))
        return `${pad}${serializeInline(node, options)}`

      const open = serializeOpenTag(node, options)
      const significant = node.children.filter(child => !isWhitespaceText(child))
      if (significant.length === 0) {
        const selfClosing = options.selfClosing === 'preserve'
          ? node.selfClosing
          : options.selfClosing
        return selfClosing
          ? `${pad}${open}/>`
          : `${pad}${open}></${node.name}>`
      }

      const inner = significant
        .map(child => serializePretty(child, depth + 1, options))
        .join(options.eol)
      return `${pad}${open}>${options.eol}${inner}${options.eol}${pad}</${node.name}>`
    }
    case 'text':
      return `${pad}${escapeText(node.value)}`
    case 'comment':
      return `${pad}<!--${node.value}-->`
    case 'cdata':
      return `${pad}<![CDATA[${node.value}]]>`
    case 'doctype':
      return `${pad}<!DOCTYPE ${node.value}>`
    case 'instruction':
      return `${pad}${serializeInline(node, options)}`
  }
}
