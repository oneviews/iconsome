import type { LexiconGlyph } from '@iconsome/lexicon'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { buildSetsRoot } from '@iconsome/iconify'
import { loadSetsLexicons } from '@iconsome/lexicon/node'
import { NamespaceRegistry } from '@iconsome/weave'
import { loadDerivedRegistryFile, writeDerivedRegistryFile } from './derived-node.ts'
import {
  DEFAULT_DERIVED_PREFIX,
  DerivedGlyphError,
  DerivedRegistry,
  evaluateExpression,
  ExpressionError,
} from './index.ts'

const USAGE = `用法：expr eval <expression> [选项]
      expr derive <name> <expression> [选项]
      expr derive --check [选项]

造字表达式求值与派生字注册/校验。

命令：
  eval    求值表达式并输出规范 path-only SVG
  derive  注册派生字到派生字清单（保存规范表达式、path-only 快照与依赖快照）
          或使用 --check 校验清单依赖是否过期

选项：
  --sets <dir>       sets 根目录（默认：sets）
  --derived <file>   eval 使用的派生字清单（默认：derived/registry.json，不存在时跳过）
  --manifest <file>  派生字清单路径（derive 默认：derived/registry.json）
  --prefix <prefix>  新清单派生字命名空间 prefix（默认：derived）
  --semantics <file> 可选语义记录 JSON 文件（LexiconGlyph 结构）
  --overwrite        覆盖已存在的派生字
  --check            只校验派生字清单（依赖快照/派生依赖是否过期）
  --json             输出 JSON
  --out <file>       eval 时将 SVG 写入文件
  -h, --help         显示帮助

示例：
  expr eval 'overlay(carbon:checkmark, carbon:favorite)'
  expr derive heart-check 'row(carbon:checkmark, carbon:favorite, gap=2)'
  expr derive --check

退出码：0 成功；1 求值/注册/校验失败；2 参数错误
`

interface EvalCliOptions {
  expression: string
  sets: string
  derived: string
  derivedExplicit: boolean
  json: boolean
  out: string | null
}

interface DeriveCliOptions {
  name: string | null
  expression: string | null
  sets: string
  manifest: string
  manifestExplicit: boolean
  prefix: string
  semantics: string | null
  overwrite: boolean
  check: boolean
  json: boolean
}

function parseEvalArgs(argv: string[]): EvalCliOptions | { error: string } | { help: true } {
  let expression = ''
  let sets = 'sets'
  let derived = 'derived/registry.json'
  let derivedExplicit = false
  let json = false
  let out: string | null = null
  for (let index = 0; index < argv.length; index++) {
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
    if (arg === '--derived') {
      const value = argv[++index]
      if (!value)
        return { error: '--derived 缺少文件参数' }
      derived = value
      derivedExplicit = true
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
    derived,
    derivedExplicit,
    json,
    out,
  }
}

function parseDeriveArgs(argv: string[]): DeriveCliOptions | { error: string } | { help: true } {
  const options: DeriveCliOptions = {
    name: null,
    expression: null,
    sets: 'sets',
    manifest: 'derived/registry.json',
    manifestExplicit: false,
    prefix: DEFAULT_DERIVED_PREFIX,
    semantics: null,
    overwrite: false,
    check: false,
    json: false,
  }
  const positionals: string[] = []
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]!
    if (arg === '-h' || arg === '--help')
      return { help: true }
    if (arg === '--json') {
      options.json = true
      continue
    }
    if (arg === '--overwrite') {
      options.overwrite = true
      continue
    }
    if (arg === '--check') {
      options.check = true
      continue
    }
    if (arg === '--sets' || arg === '--manifest' || arg === '--prefix' || arg === '--semantics') {
      const value = argv[++index]
      if (!value)
        return { error: `${arg} 缺少参数` }
      if (arg === '--sets') {
        options.sets = value
      }
      else if (arg === '--manifest') {
        options.manifest = value
        options.manifestExplicit = true
      }
      else if (arg === '--prefix') {
        options.prefix = value
      }
      else {
        options.semantics = value
      }
      continue
    }
    if (arg.startsWith('--'))
      return { error: `未知选项 "${arg}"` }
    positionals.push(arg)
  }
  if (options.check) {
    if (positionals.length > 0)
      return { error: `--check 不接受额外参数：${positionals.join(' ')}` }
    return options
  }
  if (positionals.length === 0)
    return { error: '缺少派生字名称' }
  if (positionals.length < 2)
    return { error: '缺少表达式' }
  options.name = positionals[0]!
  options.expression = positionals.slice(1).join(' ')
  return options
}

function main(argv: string[]): number {
  const [command, ...rest] = argv
  if (command === undefined || command === '--help' || command === '-h') {
    const code = command === undefined
      ? 2
      : 0
    if (code === 2)
      process.stderr.write('缺少命令\n\n')
    process.stdout.write(USAGE)
    return code
  }
  if (command === 'eval')
    return runEval(rest)
  if (command === 'derive')
    return runDerive(rest)
  process.stderr.write(`未知命令 "${command}"\n\n${USAGE}`)
  return 2
}

function loadSets(setsOption: string): {
  namespaces: ReturnType<typeof buildSetsRoot>[number]['artifact'][]
  lexicons: ReturnType<typeof loadSetsLexicons>
} | number {
  const setsDirectory = resolve(setsOption)
  if (!existsSync(setsDirectory) || !statSync(setsDirectory).isDirectory()) {
    process.stderr.write(`sets 目录不存在：${setsDirectory}\n`)
    return 1
  }
  try {
    const built = buildSetsRoot(setsDirectory, { displayPath: 'sets' })
    return {
      namespaces: built.map(item => item.artifact),
      lexicons: loadSetsLexicons(setsDirectory, { displayPath: 'sets' }),
    }
  }
  catch (error) {
    process.stderr.write(`加载字库失败：${error instanceof Error
      ? error.message
      : String(error)}\n`)
    return 1
  }
}

function loadDerivedForEval(option: string, explicit: boolean): DerivedRegistry | null | number {
  const manifestPath = resolve(option)
  if (!existsSync(manifestPath)) {
    if (!explicit)
      return null
    process.stderr.write(`派生字清单不存在：${manifestPath}\n`)
    return 1
  }
  try {
    return loadDerivedRegistryFile(manifestPath)
  }
  catch (error) {
    if (error instanceof DerivedGlyphError) {
      process.stderr.write(`派生字错误 [${error.code}]：${error.message}\n`)
      return 1
    }
    process.stderr.write(`加载派生字清单失败：${error instanceof Error
      ? error.message
      : String(error)}\n`)
    return 1
  }
}

function runEval(argv: string[]): number {
  const parsed = parseEvalArgs(argv)
  if ('help' in parsed) {
    process.stdout.write(USAGE)
    return 0
  }
  if ('error' in parsed) {
    process.stderr.write(`${parsed.error}\n\n${USAGE}`)
    return 2
  }
  const loaded = loadSets(parsed.sets)
  if (typeof loaded === 'number')
    return loaded
  const derived = loadDerivedForEval(parsed.derived, parsed.derivedExplicit)
  if (typeof derived === 'number')
    return derived
  try {
    const result = derived
      ? derived.evaluate(parsed.expression, {
          namespaces: loaded.namespaces,
          lexicons: loaded.lexicons,
        })
      : evaluateExpression(parsed.expression, {
          namespaces: loaded.namespaces,
          lexicons: loaded.lexicons,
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

function runDerive(argv: string[]): number {
  const parsed = parseDeriveArgs(argv)
  if ('help' in parsed) {
    process.stdout.write(USAGE)
    return 0
  }
  if ('error' in parsed) {
    process.stderr.write(`${parsed.error}\n\n${USAGE}`)
    return 2
  }
  const loaded = loadSets(parsed.sets)
  if (typeof loaded === 'number')
    return loaded
  const manifestPath = resolve(parsed.manifest)
  try {
    if (parsed.check)
      return checkDerivedManifest(manifestPath, loaded.namespaces, loaded.lexicons, parsed.json, parsed.manifestExplicit)
    const registry = existsSync(manifestPath)
      ? loadDerivedRegistryFile(manifestPath)
      : new DerivedRegistry(parsed.prefix)
    const semantics = parsed.semantics
      ? JSON.parse(readFileSync(resolve(parsed.semantics), 'utf8')) as Record<string, unknown>
      : undefined
    const record = registry.register(parsed.name!, parsed.expression!, {
      namespaces: loaded.namespaces,
      lexicons: loaded.lexicons,
      overwrite: parsed.overwrite,
      ...(semantics === undefined
        ? {}
        : { semantics: semantics as unknown as LexiconGlyph }),
    })
    const manifest = writeDerivedRegistryFile(manifestPath, registry)
    if (parsed.json) {
      process.stdout.write(`${JSON.stringify({
        reference: record.reference,
        expression: record.expression,
        width: record.width,
        height: record.height,
        dependencies: record.dependencies,
        manifest: parsed.manifest,
        version: manifest.version,
      }, null, 2)}\n`)
      return 0
    }
    process.stdout.write(`[DERIVED] ${record.reference} = ${record.expression} (${record.width}×${record.height}, refs: ${record.references.length}) -> ${parsed.manifest}\n`)
    return 0
  }
  catch (error) {
    if (error instanceof ExpressionError) {
      process.stderr.write(`表达式错误 [${error.code}]：${error.message}\n`)
      return 1
    }
    if (error instanceof DerivedGlyphError) {
      process.stderr.write(`派生字错误 [${error.code}]：${error.message}\n`)
      return 1
    }
    process.stderr.write(`派生字处理失败：${error instanceof Error
      ? error.message
      : String(error)}\n`)
    return 1
  }
}

function checkDerivedManifest(
  manifestPath: string,
  namespaces: ReturnType<typeof buildSetsRoot>[number]['artifact'][],
  lexicons: ReturnType<typeof loadSetsLexicons>,
  json: boolean,
  explicit: boolean,
): number {
  if (!existsSync(manifestPath)) {
    if (!explicit) {
      if (json)
        process.stdout.write(`${JSON.stringify({ valid: true, reports: [] })}\n`)
      else
        process.stdout.write('派生字清单不存在，跳过校验（0 个派生字）\n')
      return 0
    }
    process.stderr.write(`派生字清单不存在：${manifestPath}\n`)
    return 1
  }
  const registry = loadDerivedRegistryFile(manifestPath)
  const baseRegistry = new NamespaceRegistry(namespaces)
  const reports = registry.driftAll({
    registry: baseRegistry,
    lexicons,
    derived: registry,
  })
  const stale = reports.filter(report => report.stale)
  if (json) {
    process.stdout.write(`${JSON.stringify({ valid: stale.length === 0, reports }, null, 2)}\n`)
  }
  else {
    for (const report of reports) {
      if (!report.stale) {
        process.stdout.write(`[OK] ${report.reference}\n`)
        continue
      }
      process.stderr.write(`[STALE] ${report.reference}\n`)
      for (const drift of report.base)
        process.stderr.write(`  - ${drift.reference}.${drift.field}: ${String(drift.expected)} -> ${String(drift.actual)}\n`)
      for (const drift of report.derived)
        process.stderr.write(`  - derived ${drift.reference}: ${String(drift.expected)} -> ${String(drift.actual)}\n`)
      for (const error of report.errors)
        process.stderr.write(`  - ${error}\n`)
    }
    if (stale.length === 0)
      process.stdout.write(`派生字清单校验通过：${reports.length} 个派生字\n`)
    else
      process.stdout.write(`派生字清单存在 ${stale.length} 个过期派生字\n`)
  }
  return stale.length === 0
    ? 0
    : 1
}

process.exitCode = main(process.argv.slice(2))
