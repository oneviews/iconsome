import { existsSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { buildSetsRoot } from '@iconsome/iconify'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import { evaluateExpression, ExpressionError } from './index.ts'

const USAGE = `用法：expr eval <expression> [选项]

求值 iconsome 造字表达式并输出规范 path-only SVG。

选项：
  --sets <dir>   sets 根目录（默认：sets）
  --json         输出 JSON（source/width/height/body/svg/references）
  --out <file>   将 SVG 写入文件
  -h, --help     显示帮助

示例：
  expr eval 'overlay(example:check, interface:heart)'
  expr eval 'row(example:check, interface:heart, gap=2)'

退出码：0 成功；1 求值失败；2 参数错误
`

interface CliOptions {
  expression: string
  sets: string
  json: boolean
  out: string | null
}

function parseArgs(argv: string[]): CliOptions | { error: string } | { help: true } {
  if (argv.length === 0 || argv[0] !== 'eval') {
    return {
      error: argv.length === 0
        ? '缺少命令'
        : `未知命令 "${argv[0]}"`,
    }
  }
  let expression = ''
  let sets = 'sets'
  let json = false
  let out: string | null = null
  for (let index = 1; index < argv.length; index++) {
    const arg = argv[index]!
    if (arg === '-h' || arg === '--help')
      return { help: true }
    if (arg === '--json') {
      json = true
      continue
    }
    if (arg === '--sets') {
      const value = argv[++index]
      if (!value)
        return { error: '--sets 缺少目录参数' }
      sets = value
      continue
    }
    if (arg === '--out') {
      const value = argv[++index]
      if (!value)
        return { error: '--out 缺少文件参数' }
      out = value
      continue
    }
    if (arg.startsWith('--'))
      return { error: `未知选项 "${arg}"` }
    expression = expression
      ? `${expression} ${arg}`
      : arg
  }
  if (!expression.trim())
    return { error: '缺少表达式' }
  return {
    expression,
    sets,
    json,
    out,
  }
}

function main(argv: string[]): number {
  const parsed = parseArgs(argv)
  if ('help' in parsed) {
    process.stdout.write(USAGE)
    return 0
  }
  if ('error' in parsed) {
    process.stderr.write(`${parsed.error}\n\n${USAGE}`)
    return 2
  }
  const setsDirectory = resolve(parsed.sets)
  if (!existsSync(setsDirectory) || !statSync(setsDirectory).isDirectory()) {
    process.stderr.write(`sets 目录不存在：${setsDirectory}\n`)
    return 1
  }
  try {
    const built = buildSetsRoot(setsDirectory, { displayPath: 'sets' })
    const lexicons = loadSetsLexicons(setsDirectory, { displayPath: 'sets' })
    const result = evaluateExpression(parsed.expression, {
      namespaces: built.map(item => item.artifact),
      lexicons,
    })
    if (parsed.out) {
      writeFileSync(resolve(parsed.out), `${result.svg}\n`)
      process.stdout.write(`[EVAL] ${result.source} -> ${parsed.out} (${result.width}×${result.height}, refs: ${result.references.length})\n`)
      return 0
    }
    if (parsed.json) {
      process.stdout.write(`${JSON.stringify({
        source: result.source,
        width: result.width,
        height: result.height,
        body: result.body,
        svg: result.svg,
        references: result.references,
      }, null, 2)}\n`)
      return 0
    }
    process.stdout.write(`${result.svg}\n`)
    return 0
  }
  catch (error) {
    if (error instanceof ExpressionError) {
      process.stderr.write(`表达式错误 [${error.code}]：${error.message}\n`)
      return 1
    }
    process.stderr.write(`求值失败：${error instanceof Error
      ? error.message
      : String(error)}\n`)
    return 1
  }
}

process.exitCode = main(process.argv.slice(2))
