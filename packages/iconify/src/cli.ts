#!/usr/bin/env node
import type { BuiltNamespace } from './build.ts'
import type { NamespaceValidationResult, ValidationIssue } from './validate.ts'
import { existsSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { buildNamespace, buildSetsRoot, IconifyBuildError, writeBuiltNamespaces } from './build.ts'
import { ICONIFY_JSON_FILENAME } from './schema.ts'
import { validateNamespaceDirectory, validateSetsRoot } from './validate.ts'

const DEFAULT_SETS_PATH = fileURLToPath(new URL('../../../sets', import.meta.url))

const VALIDATE_USAGE = `用法：iconify validate [选项] [路径...]

校验 Iconify 命名空间目录或 sets 根目录（默认：sets）。

选项：
  --json    以 JSON 输出校验结果
  -h, --help  显示帮助

退出码：
  0  校验通过
  1  校验失败（或路径不存在）
  2  参数错误
`

const BUILD_USAGE = `用法：iconify build [选项] [路径...]

从 icons/*.svg 源文件与 iconify.json 构建可发布的 iconify.json 产物与预览数据。
默认构建仓库 sets/，输出到 dist/iconify/<prefix>/{iconify.json,preview.json} 与 index.json。

选项：
  --out <dir>  输出目录（默认：dist/iconify）
  --write      同时把规范化产物写回源 sets/<prefix>/iconify.json
  -h, --help   显示帮助

退出码：
  0  构建成功
  1  构建失败（或路径不存在）
  2  参数错误
`

const USAGE = `用法：iconify validate [选项] [路径...]
      iconify build [选项] [路径...]

可用命令：
  validate  校验命名空间（默认命令；详见 iconify validate --help）
  build     构建命名空间产物与预览数据（详见 iconify build --help）

退出码：0 成功；1 校验/构建失败或路径不存在；2 参数错误
`

interface ValidateCliOptions {
  paths: string[]
  json: boolean
  help: boolean
}

interface BuildCliOptions {
  paths: string[]
  outDir?: string
  write: boolean
  help: boolean
}

export function runCli(argv: string[]): number {
  const [first, ...rest] = argv
  if (first === 'build')
    return runBuildCli(rest)
  if (first === 'validate')
    return runValidateCli(rest)
  if (first === '--help' || first === '-h') {
    console.log(USAGE)
    return 0
  }
  return runValidateCli(argv)
}

function runValidateCli(argv: string[]): number {
  const parsed = parseValidateArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(VALIDATE_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(VALIDATE_USAGE)
    return 0
  }

  const baseDir = defaultBaseDir()
  const paths = parsed.paths.length > 0
    ? parsed.paths
    : [DEFAULT_SETS_PATH]
  const namespaces: NamespaceValidationResult[] = []
  const issues: ValidationIssue[] = []

  for (const rawPath of paths) {
    const { resolvedPath, displayPath } = resolveCliPath(rawPath, baseDir)
    if (!existsSync(resolvedPath)) {
      issues.push({ code: 'path-not-found', path: displayPath, message: '路径不存在' })
      continue
    }
    if (!statSync(resolvedPath).isDirectory()) {
      issues.push({ code: 'not-a-directory', path: displayPath, message: '路径必须是目录' })
      continue
    }
    if (existsSync(join(resolvedPath, ICONIFY_JSON_FILENAME))) {
      const result = validateNamespaceDirectory(resolvedPath, { displayPath })
      namespaces.push(result)
      issues.push(...result.issues)
    }
    else {
      const result = validateSetsRoot(resolvedPath, { displayPath })
      namespaces.push(...result.namespaces)
      issues.push(...result.issues)
    }
  }

  const valid = issues.length === 0
  if (parsed.json) {
    console.log(JSON.stringify({ valid, issues, namespaces }, null, 2))
    return valid ? 0 : 1
  }

  for (const namespace of namespaces) {
    const status = namespace.valid ? 'OK' : 'FAIL'
    console.log(`[${status}] ${namespace.directory} (icons: ${namespace.iconCount}, aliases: ${namespace.aliasCount})`)
  }
  for (const issue of issues)
    console.log(`  - ${issue.path}: ${issue.message} [${issue.code}]`)

  if (valid) {
    const iconCount = namespaces.reduce((sum, namespace) => sum + namespace.iconCount, 0)
    console.log(`校验通过：${namespaces.length} 个命名空间，${iconCount} 个图标`)
    return 0
  }
  console.log(`校验失败：${issues.length} 个错误`)
  return 1
}

function runBuildCli(argv: string[]): number {
  const parsed = parseBuildArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(BUILD_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(BUILD_USAGE)
    return 0
  }

  const baseDir = defaultBaseDir()
  const paths = parsed.paths.length > 0
    ? parsed.paths
    : [DEFAULT_SETS_PATH]
  const built: BuiltNamespace[] = []

  try {
    for (const rawPath of paths) {
      const { resolvedPath, displayPath } = resolveCliPath(rawPath, baseDir)
      if (!existsSync(resolvedPath))
        throw new IconifyBuildError('路径不存在', displayPath)
      if (!statSync(resolvedPath).isDirectory())
        throw new IconifyBuildError('路径必须是目录', displayPath)
      if (existsSync(join(resolvedPath, ICONIFY_JSON_FILENAME)))
        built.push(buildNamespace(resolvedPath, { displayPath }))
      else
        built.push(...buildSetsRoot(resolvedPath, { displayPath }))
    }

    const seen = new Set<string>()
    for (const item of built) {
      if (seen.has(item.prefix))
        throw new IconifyBuildError(`重复的命名空间 prefix "${item.prefix}"`, item.displayPath)
      seen.add(item.prefix)
    }

    const outDir = resolve(baseDir, parsed.outDir ?? 'dist/iconify')
    const written = writeBuiltNamespaces(built, { outDir, writeSources: parsed.write })
    const relativeOut = relative(baseDir, outDir)
    const outDisplay = relativeOut && !relativeOut.startsWith('..')
      ? relativeOut.replace(/\\/g, '/')
      : outDir

    const sorted = [...built].sort((a, b) => a.prefix < b.prefix
      ? -1
      : a.prefix > b.prefix
        ? 1
        : 0)
    for (const item of sorted) {
      console.log(`[BUILT] ${item.displayPath} -> ${outDisplay}/${item.prefix} (icons: ${item.preview.icons.length}, aliases: ${item.preview.aliases.length}, total: ${item.preview.total}, version: ${item.preview.version ?? '-'})`)
    }
    if (parsed.write)
      console.log(`已同步 ${written.sourcePaths.length} 个源 iconify.json`)
    console.log(`构建通过：${built.length} 个命名空间，写入 ${written.artifactPaths.length + written.previewPaths.length + 1} 个产物`)
    return 0
  }
  catch (error) {
    if (error instanceof IconifyBuildError) {
      console.error(`构建失败：${error.path}: ${error.message}`)
    }
    else {
      console.error(`构建失败：${error instanceof Error
        ? error.message
        : String(error)}`)
    }
    return 1
  }
}

function parseValidateArgs(argv: string[]): ValidateCliOptions | { error: string } {
  const options: ValidateCliOptions = { paths: [], json: false, help: false }
  let positionalOnly = false
  for (const arg of argv) {
    if (!positionalOnly && arg === '--') {
      positionalOnly = true
      continue
    }
    if (!positionalOnly && (arg === '--help' || arg === '-h')) {
      options.help = true
      continue
    }
    if (!positionalOnly && arg === '--json') {
      options.json = true
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    options.paths.push(arg)
  }
  return options
}

function parseBuildArgs(argv: string[]): BuildCliOptions | { error: string } {
  const options: BuildCliOptions = { paths: [], write: false, help: false }
  let positionalOnly = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (!positionalOnly && arg === '--') {
      positionalOnly = true
      continue
    }
    if (!positionalOnly && (arg === '--help' || arg === '-h')) {
      options.help = true
      continue
    }
    if (!positionalOnly && arg === '--write') {
      options.write = true
      continue
    }
    if (!positionalOnly && (arg === '--out' || arg.startsWith('--out='))) {
      const value = arg === '--out'
        ? argv[++i]
        : arg.slice('--out='.length)
      if (!value)
        return { error: '--out 需要一个目录参数' }
      options.outDir = value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    options.paths.push(arg)
  }
  return options
}

function defaultBaseDir(): string {
  return process.env.INIT_CWD || process.cwd()
}

function resolveCliPath(rawPath: string, baseDir: string): { resolvedPath: string, displayPath: string } {
  if (rawPath === DEFAULT_SETS_PATH)
    return { resolvedPath: rawPath, displayPath: 'sets' }
  return {
    resolvedPath: resolve(baseDir, rawPath),
    displayPath: rawPath.replace(/\\/g, '/').replace(/\/+$/, '') || '.',
  }
}

function isDirectExecution(): boolean {
  const entry = process.argv[1]
  if (!entry)
    return false
  try {
    return resolve(entry) === fileURLToPath(import.meta.url)
  }
  catch {
    return false
  }
}

if (isDirectExecution())
  process.exitCode = runCli(process.argv.slice(2))
