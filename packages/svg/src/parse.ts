import type {
  SvgAttribute,
  SvgCdata,
  SvgComment,
  SvgDoctype,
  SvgDocument,
  SvgElement,
  SvgNode,
  SvgProcessingInstruction,
  SvgText,
} from './types.ts'
import { SvgParseError } from './errors.ts'

const NAME_START = /[\p{L}_:]/u
const NAME_CHAR = /[\p{L}\p{N}_.:-]/u

export function parseSvg(source: string): SvgDocument {
  return new Parser(source).parseDocument()
}

class Parser {
  private pos = 0
  private readonly source: string

  constructor(source: string) {
    this.source = source
  }

  parseDocument(): SvgDocument {
    const children: SvgNode[] = []
    let roots = 0

    while (!this.eof()) {
      if (this.startsWith('<!--')) {
        children.push(this.parseComment())
        continue
      }
      if (this.startsWith('<?')) {
        children.push(this.parseInstruction())
        continue
      }
      if (this.startsWith('<!DOCTYPE')) {
        if (roots > 0)
          this.error('DOCTYPE must appear before the root element')
        children.push(this.parseDoctype())
        continue
      }
      if (this.startsWith('<![CDATA['))
        this.error('CDATA is not allowed outside the root element')
      if (this.startsWith('</'))
        this.error('Unexpected closing tag')
      if (this.charAt() === '<') {
        if (roots > 0)
          this.error('Only one root element is allowed')
        children.push(this.parseElement())
        roots++
        continue
      }
      const text = this.parseText()
      if (text.value.trim() !== '')
        this.error('Text is not allowed outside the root element')
      children.push(text)
    }

    if (roots === 0)
      this.error('Missing root element')

    return { type: 'document', children }
  }

  private parseElement(): SvgElement {
    const start = this.pos
    this.pos++
    const name = this.parseName()
    const attributes: SvgAttribute[] = []
    const seen = new Set<string>()
    let selfClosing = false

    for (;;) {
      this.skipWhitespace()
      if (this.eof())
        this.error(`Unterminated start tag <${name}>`, start)
      if (this.startsWith('/>')) {
        this.pos += 2
        selfClosing = true
        break
      }
      if (this.charAt() === '>') {
        this.pos++
        break
      }

      const attrStart = this.pos
      const attrName = this.parseName()
      if (seen.has(attrName))
        this.error(`Duplicate attribute "${attrName}"`, attrStart)
      seen.add(attrName)

      this.skipWhitespace()
      if (this.charAt() !== '=')
        this.error(`Expected "=" after attribute "${attrName}"`)
      this.pos++
      this.skipWhitespace()

      const quote = this.charAt()
      if (quote !== '"' && quote !== '\'')
        this.error(`Attribute "${attrName}" value must be quoted`)
      const value = this.parseAttributeValue(quote)
      attributes.push({ name: attrName, value, quote })
    }

    const children: SvgNode[] = []
    if (!selfClosing) {
      for (;;) {
        if (this.eof())
          this.error(`Unclosed element <${name}>`, start)
        if (this.startsWith('</')) {
          const closeStart = this.pos
          this.pos += 2
          const closeName = this.parseName()
          this.skipWhitespace()
          if (this.charAt() !== '>')
            this.error(`Malformed closing tag </${closeName}>`, closeStart)
          this.pos++
          if (closeName !== name)
            this.error(`Mismatched closing tag </${closeName}>, expected </${name}>`, closeStart)
          break
        }
        if (this.startsWith('<!--')) {
          children.push(this.parseComment())
          continue
        }
        if (this.startsWith('<?')) {
          children.push(this.parseInstruction())
          continue
        }
        if (this.startsWith('<![CDATA[')) {
          children.push(this.parseCdata())
          continue
        }
        if (this.startsWith('<!'))
          this.error('Unsupported markup declaration')
        if (this.charAt() === '<') {
          children.push(this.parseElement())
          continue
        }
        children.push(this.parseText())
      }
    }

    return {
      type: 'element',
      name,
      attributes,
      children,
      selfClosing,
    }
  }

  private parseComment(): SvgComment {
    const start = this.pos
    const end = this.source.indexOf('-->', this.pos + 4)
    if (end === -1)
      this.error('Unterminated comment', start)
    const value = this.source.slice(this.pos + 4, end)
    this.pos = end + 3
    return { type: 'comment', value }
  }

  private parseInstruction(): SvgProcessingInstruction {
    const start = this.pos
    this.pos += 2
    const target = this.parseName()
    const dataStart = this.pos
    const end = this.source.indexOf('?>', this.pos)
    if (end === -1)
      this.error('Unterminated processing instruction', start)
    const data = this.source.slice(dataStart, end).trim()
    this.pos = end + 2
    return { type: 'instruction', target, data }
  }

  private parseDoctype(): SvgDoctype {
    const start = this.pos
    this.pos += '<!DOCTYPE'.length
    let depth = 0
    let quote = ''
    let i = this.pos
    for (; i < this.source.length; i++) {
      const ch = this.source.charAt(i)
      if (quote) {
        if (ch === quote)
          quote = ''
        continue
      }
      if (ch === '"' || ch === '\'') {
        quote = ch
        continue
      }
      if (ch === '[') {
        depth++
        continue
      }
      if (ch === ']') {
        if (depth > 0)
          depth--
        continue
      }
      if (ch === '>' && depth === 0)
        break
    }
    if (i >= this.source.length)
      this.error('Unterminated doctype', start)
    const value = this.source.slice(this.pos, i).trim()
    this.pos = i + 1
    return { type: 'doctype', value }
  }

  private parseCdata(): SvgCdata {
    const start = this.pos
    const end = this.source.indexOf(']]>', this.pos + '<![CDATA['.length)
    if (end === -1)
      this.error('Unterminated CDATA section', start)
    const value = this.source.slice(this.pos + '<![CDATA['.length, end)
    this.pos = end + 3
    return { type: 'cdata', value }
  }

  private parseText(): SvgText {
    let value = ''
    while (!this.eof() && this.charAt() !== '<') {
      if (this.charAt() === '&') {
        value += this.parseEntity()
        continue
      }
      value += this.charAt()
      this.pos++
    }
    return { type: 'text', value }
  }

  private parseAttributeValue(quote: '"' | '\''): string {
    const start = this.pos
    this.pos++
    let value = ''
    for (;;) {
      if (this.eof())
        this.error('Unterminated attribute value', start)
      const ch = this.charAt()
      if (ch === quote) {
        this.pos++
        return value
      }
      if (ch === '<')
        this.error('Attribute value cannot contain "<"')
      if (ch === '&') {
        value += this.parseEntity()
        continue
      }
      value += ch
      this.pos++
    }
  }

  private parseEntity(): string {
    const start = this.pos
    const end = this.source.indexOf(';', this.pos + 1)
    if (end === -1)
      this.error('Unterminated entity reference', start)
    const body = this.source.slice(this.pos + 1, end)
    this.pos = end + 1

    switch (body) {
      case 'amp':
        return '&'
      case 'lt':
        return '<'
      case 'gt':
        return '>'
      case 'quot':
        return '"'
      case 'apos':
        return '\''
    }

    if (body.startsWith('#x') || body.startsWith('#X')) {
      const hex = body.slice(2)
      if (!/^[0-9A-F]+$/i.test(hex))
        this.error(`Invalid entity reference &${body};`, start)
      return this.fromCodePoint(Number.parseInt(hex, 16), body, start)
    }
    if (body.startsWith('#')) {
      const digits = body.slice(1)
      if (!/^\d+$/.test(digits))
        this.error(`Invalid entity reference &${body};`, start)
      return this.fromCodePoint(Number.parseInt(digits, 10), body, start)
    }
    this.error(`Unknown entity reference &${body};`, start)
  }

  private fromCodePoint(code: number, body: string, offset: number): string {
    if (!Number.isFinite(code) || code <= 0 || code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF))
      this.error(`Invalid character code in entity &${body};`, offset)
    return String.fromCodePoint(code)
  }

  private parseName(): string {
    const start = this.pos
    if (!NAME_START.test(this.charAt()))
      this.error('Expected a valid XML name')
    this.pos++
    while (!this.eof() && NAME_CHAR.test(this.charAt()))
      this.pos++
    return this.source.slice(start, this.pos)
  }

  private skipWhitespace(): void {
    while (!this.eof() && /[ \t\n\r]/.test(this.charAt()))
      this.pos++
  }

  private eof(): boolean {
    return this.pos >= this.source.length
  }

  private charAt(offset = 0): string {
    return this.source.charAt(this.pos + offset)
  }

  private startsWith(text: string): boolean {
    return this.source.startsWith(text, this.pos)
  }

  private error(message: string, offset = this.pos): never {
    throw new SvgParseError(message, this.source, offset)
  }
}
