#!/usr/bin/env node
import type { NamespaceValidationResult, ValidationIssue } from './validate.ts'
import { existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { ICONIFY_JSON_FILENAME } from './schema.ts'
import { validateNamespaceDirectory, validateSetsRoot } from './validate.ts'

const USAGE = `用法：iconify validate [选项] [路径...]

校验 Iconify 命名空间目录或 sets 根目录（默认：sets）。

选项：
  --json    以 JSON 输出校验结果
  -h, --help  显示帮助

退出码：
  0  校验通过
  1  校验失败（或路径不存在）
  2  参数错误
`

interface CliOptions {
  paths: string[]
  json: boolean
  help: boolean
}

export function runCli(argv: string[]): number {
  const parsed = parseArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(USAGE)
    return 0
  }

  const defaultSetsPath = fileURLToPath(new URL('../../../sets', import.meta.url))
  const paths = parsed.paths.length > 0
    ? parsed.paths
    : [defaultSetsPath]
  const baseDir = process.env.INIT_CWD || process.cwd()
  const namespaces: NamespaceValidationResult[] = []
  const issues: ValidationIssue[] = []

  for (const rawPath of paths) {
    const resolvedPath = rawPath === defaultSetsPath
      ? rawPath
      : resolve(baseDir, rawPath)
    const displayPath = rawPath === defaultSetsPath
      ? 'sets'
      : rawPath.replace(/\\/g, '/').replace(/\/+$/, '') || '.'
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

function parseArgs(argv: string[]): CliOptions | { error: string } {
  const options: CliOptions = { paths: [], json: false, help: false }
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
    if (!positionalOnly && arg.startsWith('-')) {
      return { error: `未知选项：${arg}` }
    }
    options.paths.push(arg)
  }
  return options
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
