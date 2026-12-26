import type { ExpressionNode, ExpressionValue } from './ast.ts'
import { ExpressionError, serializeExpression } from './ast.ts'

const TOKEN_CHAR = /[\w.:-]/
const NAME_PATTERN = /^[a-z][a-z0-9]*$/
const OPTION_NAME_PATTERN = /^[a-z][A-Za-z0-9-]*$/
const VALUE_PATTERN = /^[A-Z_][\w-]*$/i
const REFERENCE_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/
const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i

export const DEFAULT_MAX_EXPRESSION_LENGTH = 4096
const MAX_PARSE_DEPTH = 64

export interface ParseExpressionOptions {
  maxLength?: number
}

export function parseExpression(source: string, options: ParseExpressionOptions = {}): ExpressionNode {
  const maxLength = options.maxLength ?? DEFAULT_MAX_EXPRESSION_LENGTH
  if (source.length > maxLength)
    throw new ExpressionError('length-limit', `表达式长度 ${source.length} 超过上限 ${maxLength}`)
  const parser = new Parser(source)
  const node = parser.parseNode(0)
  parser.skipWhitespace()
  if (!parser.eof())
    parser.fail(`表达式末尾存在多余内容 "${parser.remainingPreview()}"`)
  return node
}

export function canonicalizeExpression(source: string, options: ParseExpressionOptions = {}): string {
  return serializeExpression(parseExpression(source, options))
}

class Parser {
  private readonly source: string
  private pos = 0

  constructor(source: string) {
    this.source = source
  }

  parseNode(depth: number): ExpressionNode {
    if (depth > MAX_PARSE_DEPTH)
      this.fail(`表达式嵌套超过语法解析上限 ${MAX_PARSE_DEPTH}`)
    this.skipWhitespace()
    const start = this.pos
    if (this.eof())
      this.fail('表达式为空', start)
    if (this.charAt() === '"' || this.charAt() === '\'')
      this.fail('表达式顶层不能是字符串值', start)
    const token = this.readToken()
    if (token.includes(':')) {
      if (!REFERENCE_PATTERN.test(token))
        this.fail(`无效的图标引用 "${token}"，应为 prefix:name`, start)
      this.skipWhitespace()
      if (this.charAt() === '(')
        this.fail('图标引用后不能直接跟参数列表', this.pos)
      return { type: 'reference', reference: token }
    }
    if (!NAME_PATTERN.test(token))
      this.fail(`无效的表达式标识 "${token}"`, start)
    this.skipWhitespace()
    if (this.charAt() !== '(')
      this.fail(`"${token}" 后缺少 "("；表达式必须是 prefix:name 或 操作名(...)`, this.pos)
    return this.parseCall(token, depth, start)
  }

  private parseCall(name: string, depth: number, start: number): ExpressionNode {
    this.pos++
    this.skipWhitespace()
    const args: ExpressionNode[] = []
    const options: Record<string, ExpressionValue> = {}
    if (this.charAt() === ')') {
      this.pos++
      return { type: 'call', name, args, options }
    }
    for (;;) {
      this.skipWhitespace()
      if (this.eof())
        this.fail(`操作 ${name}(...) 缺少右括号`, start)
      if (this.charAt() === ')' || this.charAt() === ',')
        this.fail(`操作 ${name}(...) 缺少参数`, this.pos)
      if (this.looksLikeOption()) {
        const keyStart = this.pos
        const key = this.readToken()
        if (!OPTION_NAME_PATTERN.test(key))
          this.fail(`无效的选项名 "${key}"`, keyStart)
        if (Object.hasOwn(options, key))
          this.fail(`选项 "${key}" 重复`, keyStart)
        this.skipWhitespace()
        if (this.charAt() !== '=')
          this.fail(`选项 "${key}" 后缺少 "="`, this.pos)
        this.pos++
        this.skipWhitespace()
        options[key] = this.parseValue()
      }
      else {
        args.push(this.parseNode(depth + 1))
      }
      this.skipWhitespace()
      if (this.charAt() === ',') {
        this.pos++
        continue
      }
      if (this.charAt() === ')') {
        this.pos++
        break
      }
      if (this.eof())
        this.fail(`操作 ${name}(...) 缺少右括号`, start)
      this.fail(`操作 ${name}(...) 的参数之间需要 "," 或 ")"`, this.pos)
    }
    return { type: 'call', name, args, options }
  }

  private looksLikeOption(): boolean {
    const saved = this.pos
    this.skipWhitespace()
    if (!/[A-Z_]/i.test(this.charAt())) {
      this.pos = saved
      return false
    }
    const token = this.readToken()
    this.skipWhitespace()
    const isOption = this.charAt() === '=' && !token.includes(':')
    this.pos = saved
    return isOption
  }

  private parseValue(): ExpressionValue {
    this.skipWhitespace()
    const char = this.charAt()
    if (char === '"' || char === '\'')
      return this.parseString()
    if (/[\d+.-]/.test(char))
      return this.parseNumber()
    const start = this.pos
    const token = this.readToken()
    if (!VALUE_PATTERN.test(token))
      this.fail(`无效的选项值 "${token}"`, start)
    if (token === 'true')
      return true
    if (token === 'false')
      return false
    return token
  }

  private parseString(): string {
    const start = this.pos
    const quote = this.charAt()
    this.pos++
    let value = ''
    while (!this.eof()) {
      const char = this.charAt()
      if (char === quote) {
        this.pos++
        return value
      }
      if (char === '\\') {
        this.pos++
        const escape = this.charAt()
        if (escape === '') {
          this.fail('字符串转义未完成', start)
        }
        switch (escape) {
          case '"':
          case '\'':
          case '\\':
          case '/':
            value += escape
            break
          case 'n':
            value += '\n'
            break
          case 'r':
            value += '\r'
            break
          case 't':
            value += '\t'
            break
          default:
            this.fail(`不支持的字符串转义 "\\${escape}"`, this.pos - 1)
        }
        this.pos++
        continue
      }
      value += char
      this.pos++
    }
    this.fail('字符串缺少结束引号', start)
  }

  private parseNumber(): number {
    const start = this.pos
    const rest = this.source.slice(this.pos)
    const match = NUMBER_PATTERN.exec(rest)
    if (!match)
      this.fail('无效的数字', start)
    this.pos += match[0].length
    if (/[\w.]/.test(this.charAt()))
      this.fail('数字后存在非法字符', this.pos)
    const value = Number(match[0])
    if (!Number.isFinite(value))
      this.fail('数字必须有限', start)
    return value
  }

  private readToken(): string {
    const start = this.pos
    while (!this.eof() && TOKEN_CHAR.test(this.charAt()))
      this.pos++
    if (this.pos === start)
      this.fail(`意外字符 "${this.charAt()}"`, start)
    return this.source.slice(start, this.pos)
  }

  skipWhitespace(): void {
    while (!this.eof() && /\s/.test(this.charAt()))
      this.pos++
  }

  eof(): boolean {
    return this.pos >= this.source.length
  }

  remainingPreview(): string {
    return this.source.slice(this.pos, this.pos + 24)
  }

  fail(message: string, offset = this.pos): never {
    throw new ExpressionError('syntax-error', `${message}（位置 ${offset + 1}）`, { offset })
  }

  private charAt(offset = 0): string {
    return this.source.charAt(this.pos + offset)
  }
}
