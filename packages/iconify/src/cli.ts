#!/usr/bin/env node
import type { BuiltNamespace } from './build.ts'
import type { NamespaceValidationResult, ValidationIssue } from './validate.ts'
import { existsSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { buildNamespace, buildSetsRoot, IconifyBuildError, writeBuiltNamespaces } from './build.ts'
import {
  addIconToNamespace,
  createNamespaceScaffold,
  IconifyContributeError,
  listNamespaces,
  removeFromNamespace,
  updateNamespaceMeta,
  upsertIconAlias,
} from './contribute.ts'
import { readDerivedManifestFile, writeDerivedNamespace } from './derived.ts'
import { ICONIFY_JSON_FILENAME } from './schema.ts'
import { validateNamespaceDirectory, validateSetsRoot } from './validate.ts'

const DEFAULT_SETS_PATH = fileURLToPath(new URL('../../../sets', import.meta.url))

const VALIDATE_USAGE = `用法：iconify validate [选项] [路径...]

校验 Iconify 命名空间目录或 sets 根目录（默认：sets）。

选项：
  --json              以 JSON 输出校验结果
  --require-contours  强制 outline 轮廓策略（禁止 stroke / fill none / 开放子路径 / evenodd / 绕向错误）
  -h, --help          显示帮助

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

const INIT_USAGE = `用法：iconify init <prefix> [选项]

创建新的命名空间脚手架：sets/<prefix>/iconify.json 与 icons/ 目录。

选项：
  --sets <dir>      sets 根目录（默认：sets）
  --name <name>     命名空间显示名称（默认：prefix）
  --author <name>   作者名称（写入 info.author.name）
  --license <id>    许可标识（写入 info.license.title / spdx）
  --category <cat>  分类（写入 info.category）
  --tag <tag>       标签（可重复）
  --palette         标记为多色图标（palette: true，默认 false）
  --width <n>       默认图标宽度（默认 24）
  --height <n>      默认图标高度（默认 24）
  -h, --help        显示帮助

退出码：
  0  创建成功
  1  创建失败（prefix 非法 / 命名空间已存在等）
  2  参数错误
`

const ADD_USAGE = `用法：iconify add <prefix> <icon-name> <svg-file> [选项]

将 SVG 文件规范化后写入 sets/<prefix>/icons/<icon-name>.svg，并通过构建同步 iconify.json
（body、尺寸覆盖、info.total、info.version）。

选项：
  --sets <dir>  sets 根目录（默认：sets）
  --force       覆盖已存在的同名图标（保留 iconify.json 中已有的图标元数据）
  -h, --help    显示帮助

退出码：
  0  添加/更新成功
  1  添加失败（命名空间或源文件缺失、图标冲突、构建失败等）
  2  参数错误
`

const ALIAS_USAGE = `用法：iconify alias <prefix> <alias-name> <parent> [选项]

在 iconify.json 中添加或更新别名（alias），并通过构建同步清单（info.total / info.version）。

选项：
  --sets <dir>     sets 根目录（默认：sets）
  --rotate <n>     旋转（0-3 个 90° 步进）
  --h-flip         水平翻转
  --v-flip         垂直翻转
  --hidden         标记为隐藏
  --width <n>      别名宽度覆盖（大于 0）
  --height <n>     别名高度覆盖（大于 0）
  -h, --help       显示帮助

退出码：
  0  设置成功
  1  设置失败（命名空间/parent 缺失、名称冲突、构建失败等）
  2  参数错误
`

const REMOVE_USAGE = `用法：iconify remove <prefix> <name> [选项]

移除命名空间中的图标或别名。移除图标会删除对应 icons/<name>.svg 并同步 iconify.json；
若图标被别名引用需使用 --force（同时移除依赖别名）；不能移除最后一个图标。

选项：
  --sets <dir>  sets 根目录（默认：sets）
  --force       同时移除依赖该图标的别名
  -h, --help    显示帮助

退出码：
  0  移除成功
  1  移除失败（条目不存在、被别名引用、最后一个图标、构建失败等）
  2  参数错误
`

const LIST_USAGE = `用法：iconify list [prefix] [选项]

列出 sets 根目录下命名空间概览；指定 prefix 时列出该命名空间的图标与别名。

选项：
  --sets <dir>  sets 根目录（默认：sets）
  --json        以 JSON 输出
  -h, --help    显示帮助

退出码：
  0  成功
  1  读取失败（sets/命名空间/清单不存在或无效）
  2  参数错误
`

const META_USAGE = `用法：iconify meta <prefix> [选项]

更新命名空间 iconify.json 的 info 元数据并重建清单（不修改图标与别名）。

选项：
  --sets <dir>      sets 根目录（默认：sets）
  --name <name>     更新 info.name
  --author <name>   更新 info.author.name
  --license <id>    更新 info.license.title / spdx
  --version <ver>   更新 info.version
  --category <cat>  更新 info.category
  --tag <tag>       替换 info.tags（可重复）
  --clear-tags      清空 info.tags（与 --tag 互斥）
  --palette         标记为多色（palette: true）
  --palette-only    标记为纯多色（palette: "only"）
  --no-palette      标记为非多色（palette: false）
  -h, --help        显示帮助

退出码：
  0  更新成功
  1  更新失败（命名空间/清单缺失、参数值非法、构建失败等）
  2  参数错误
`

const DERIVED_USAGE = `用法：iconify derived <manifest-file> [选项]

从 iconsome-derived 派生字清单导出标准 Iconify 命名空间目录
（<out>/iconify.json 与 <out>/preview.json，路径为规范 path-only body）。

选项：
  --out <dir>    输出目录（默认：dist/iconify/derived）
  --name <name>  导出命名空间显示名称（默认：Derived glyphs）
  --json         以 JSON 输出导出摘要
  -h, --help     显示帮助

退出码：
  0  导出成功
  1  导出失败（清单缺失/无效/校验失败等）
  2  参数错误
`

const USAGE = `用法：iconify validate [选项] [路径...]
      iconify build [选项] [路径...]
      iconify init <prefix> [选项]
      iconify add <prefix> <icon-name> <svg-file> [选项]
      iconify alias <prefix> <alias-name> <parent> [选项]
      iconify remove <prefix> <name> [选项]
      iconify meta <prefix> [选项]
      iconify list [prefix] [选项]
      iconify derived <manifest-file> [选项]

可用命令：
  validate  校验命名空间（默认命令；详见 iconify validate --help）
  build     构建命名空间产物与预览数据（详见 iconify build --help）
  init      创建命名空间脚手架（详见 iconify init --help）
  add       添加/替换图标源文件并同步 iconify.json（详见 iconify add --help）
  alias     添加/更新别名（详见 iconify alias --help）
  remove    移除图标或别名（详见 iconify remove --help）
  meta      更新命名空间 info 元数据（详见 iconify meta --help）
  list      列出命名空间与条目（详见 iconify list --help）
  derived   从派生字清单导出标准 Iconify 命名空间（详见 iconify derived --help）

退出码：0 成功；1 校验/构建/贡献命令失败或路径不存在；2 参数错误
`

interface ValidateCliOptions {
  paths: string[]
  json: boolean
  requireContours: boolean
  help: boolean
}

interface BuildCliOptions {
  paths: string[]
  outDir?: string
  write: boolean
  help: boolean
}

interface InitCliOptions {
  prefix?: string
  setsRoot?: string
  name?: string
  author?: string
  license?: string
  category?: string
  tags: string[]
  palette: boolean
  width?: number
  height?: number
  help: boolean
}

interface AddCliOptions {
  prefix?: string
  iconName?: string
  svgPath?: string
  setsRoot?: string
  force: boolean
  help: boolean
}

interface AliasCliOptions {
  prefix?: string
  aliasName?: string
  parent?: string
  setsRoot?: string
  rotate?: number
  hFlip?: boolean
  vFlip?: boolean
  hidden?: boolean
  width?: number
  height?: number
  help: boolean
}

interface RemoveCliOptions {
  prefix?: string
  name?: string
  setsRoot?: string
  force: boolean
  help: boolean
}

interface MetaCliOptions {
  prefix?: string
  setsRoot?: string
  name?: string
  author?: string
  license?: string
  version?: string
  category?: string
  tags?: string[]
  clearTags: boolean
  palette?: boolean | 'only'
  help: boolean
}

interface ListCliOptions {
  prefix?: string
  setsRoot?: string
  json: boolean
  help: boolean
}

export function runCli(argv: string[]): number {
  const [first, ...rest] = argv
  if (first === 'build')
    return runBuildCli(rest)
  if (first === 'init')
    return runInitCli(rest)
  if (first === 'add')
    return runAddCli(rest)
  if (first === 'alias')
    return runAliasCli(rest)
  if (first === 'remove')
    return runRemoveCli(rest)
  if (first === 'meta')
    return runMetaCli(rest)
  if (first === 'list')
    return runListCli(rest)
  if (first === 'validate')
    return runValidateCli(rest)
  if (first === 'derived')
    return runDerivedCli(rest)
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
      const result = validateNamespaceDirectory(resolvedPath, {
        displayPath,
        requireContours: parsed.requireContours,
      })
      namespaces.push(result)
      issues.push(...result.issues)
    }
    else {
      const result = validateSetsRoot(resolvedPath, {
        displayPath,
        requireContours: parsed.requireContours,
      })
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

function runInitCli(argv: string[]): number {
  const parsed = parseInitArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(INIT_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(INIT_USAGE)
    return 0
  }
  if (!parsed.prefix) {
    console.error('缺少命名空间 prefix')
    console.error(INIT_USAGE)
    return 2
  }

  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = createNamespaceScaffold({
      prefix: parsed.prefix,
      setsRoot,
      name: parsed.name,
      author: parsed.author,
      license: parsed.license,
      category: parsed.category,
      tags: parsed.tags,
      palette: parsed.palette,
      width: parsed.width,
      height: parsed.height,
    })
    console.log(`[INIT] ${result.prefix} -> ${displayCliPath(result.directory, baseDir)}`)
    console.log(`已创建 ${ICONIFY_JSON_FILENAME} 与 icons/；下一步：iconify add ${result.prefix} <icon-name> <svg-file>`)
    return 0
  }
  catch (error) {
    reportContributeError('初始化失败', error)
    return 1
  }
}

function runAddCli(argv: string[]): number {
  const parsed = parseAddArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(ADD_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(ADD_USAGE)
    return 0
  }
  if (!parsed.prefix || !parsed.iconName || !parsed.svgPath) {
    console.error('参数不足：需要 <prefix> <icon-name> <svg-file>')
    console.error(ADD_USAGE)
    return 2
  }

  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = addIconToNamespace({
      prefix: parsed.prefix,
      iconName: parsed.iconName,
      svgPath: parsed.svgPath,
      setsRoot,
      force: parsed.force,
    })
    const iconCount = Object.keys(result.manifest.icons ?? {}).length
    const aliasCount = Object.keys(result.manifest.aliases ?? {}).length
    const total = result.manifest.info?.total ?? iconCount + aliasCount
    const version = result.manifest.info?.version ?? '-'
    console.log(`[${result.replaced ? 'UPDATED' : 'ADDED'}] ${result.prefix}:${result.iconName} -> ${displayCliPath(result.sourcePath, baseDir)} (icons: ${iconCount}, total: ${total}, version: ${version})`)
    return 0
  }
  catch (error) {
    reportContributeError('添加图标失败', error)
    return 1
  }
}

function reportContributeError(prefixText: string, error: unknown): void {
  if (error instanceof IconifyContributeError) {
    console.error(`${prefixText}：${error.path}: ${error.message} [${error.code}]`)
    return
  }
  console.error(`${prefixText}：${errorMessage(error)}`)
}

function parseInitArgs(argv: string[]): InitCliOptions | { error: string } {
  const options: InitCliOptions = { tags: [], palette: false, help: false }
  const positionals: string[] = []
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
    if (!positionalOnly && arg === '--palette') {
      options.palette = true
      continue
    }
    if (!positionalOnly && (arg === '--sets' || arg.startsWith('--sets='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.setsRoot = result.value
      continue
    }
    if (!positionalOnly && (arg === '--name' || arg.startsWith('--name='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.name = result.value
      continue
    }
    if (!positionalOnly && (arg === '--author' || arg.startsWith('--author='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.author = result.value
      continue
    }
    if (!positionalOnly && (arg === '--license' || arg.startsWith('--license='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.license = result.value
      continue
    }
    if (!positionalOnly && (arg === '--category' || arg.startsWith('--category='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.category = result.value
      continue
    }
    if (!positionalOnly && (arg === '--tag' || arg.startsWith('--tag='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.tags.push(result.value!)
      continue
    }
    if (!positionalOnly && (arg === '--width' || arg.startsWith('--width='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      const value = Number(result.value)
      if (!Number.isFinite(value) || value <= 0)
        return { error: '--width 需要大于 0 的数字' }
      options.width = value
      continue
    }
    if (!positionalOnly && (arg === '--height' || arg.startsWith('--height='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      const value = Number(result.value)
      if (!Number.isFinite(value) || value <= 0)
        return { error: '--height 需要大于 0 的数字' }
      options.height = value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length === 0)
    return { error: '缺少命名空间 prefix' }
  if (positionals.length > 1)
    return { error: `多余的参数：${positionals.slice(1).join(' ')}` }
  options.prefix = positionals[0]
  return options
}

function parseAddArgs(argv: string[]): AddCliOptions | { error: string } {
  const options: AddCliOptions = { force: false, help: false }
  const positionals: string[] = []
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
    if (!positionalOnly && arg === '--force') {
      options.force = true
      continue
    }
    if (!positionalOnly && (arg === '--sets' || arg.startsWith('--sets='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.setsRoot = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 3)
    return { error: '参数不足：需要 <prefix> <icon-name> <svg-file>' }
  if (positionals.length > 3)
    return { error: `多余的参数：${positionals.slice(3).join(' ')}` }
  options.prefix = positionals[0]
  options.iconName = positionals[1]
  options.svgPath = positionals[2]
  return options
}

function readOptionValue(arg: string, argv: string[], index: number): { value?: string, nextIndex: number, error?: string } {
  const equals = arg.indexOf('=')
  if (equals !== -1) {
    const value = arg.slice(equals + 1)
    if (value === '')
      return { nextIndex: index, error: `选项 ${arg.slice(0, equals)} 需要一个参数值` }
    return { value, nextIndex: index }
  }
  const next = argv[index + 1]
  if (next === undefined || next.startsWith('-'))
    return { nextIndex: index, error: `选项 ${arg} 需要一个参数值` }
  return { value: next, nextIndex: index + 1 }
}

function displayCliPath(path: string, baseDir: string): string {
  const rel = relative(baseDir, path)
  return rel && !rel.startsWith('..') && !rel.startsWith('/')
    ? rel.replace(/\\/g, '/')
    : path
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}

function runAliasCli(argv: string[]): number {
  const parsed = parseAliasArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(ALIAS_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(ALIAS_USAGE)
    return 0
  }
  if (!parsed.prefix || !parsed.aliasName || !parsed.parent) {
    console.error('参数不足：需要 <prefix> <alias-name> <parent>')
    console.error(ALIAS_USAGE)
    return 2
  }

  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = upsertIconAlias({
      prefix: parsed.prefix,
      setsRoot,
      aliasName: parsed.aliasName,
      parent: parsed.parent,
      rotate: parsed.rotate,
      hFlip: parsed.hFlip,
      vFlip: parsed.vFlip,
      hidden: parsed.hidden,
      width: parsed.width,
      height: parsed.height,
    })
    const aliasCount = Object.keys(result.manifest.aliases ?? {}).length
    const total = result.manifest.info?.total ?? Object.keys(result.manifest.icons ?? {}).length + aliasCount
    const version = result.manifest.info?.version ?? '-'
    console.log(`[ALIAS] ${result.prefix}:${result.aliasName} -> ${result.parent} (${result.updated ? 'updated' : 'added'}, aliases: ${aliasCount}, total: ${total}, version: ${version})`)
    return 0
  }
  catch (error) {
    reportContributeError('设置别名失败', error)
    return 1
  }
}

function runRemoveCli(argv: string[]): number {
  const parsed = parseRemoveArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(REMOVE_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(REMOVE_USAGE)
    return 0
  }
  if (!parsed.prefix || !parsed.name) {
    console.error('参数不足：需要 <prefix> <name>')
    console.error(REMOVE_USAGE)
    return 2
  }

  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = removeFromNamespace({
      prefix: parsed.prefix,
      setsRoot,
      name: parsed.name,
      force: parsed.force,
    })
    const suffix = result.removedAliases.length > 0
      ? `; removed aliases: ${result.removedAliases.join(', ')}`
      : ''
    console.log(`[REMOVED] ${result.prefix}:${result.name} (${result.kind}${suffix})`)
    return 0
  }
  catch (error) {
    reportContributeError('移除失败', error)
    return 1
  }
}

function runMetaCli(argv: string[]): number {
  const parsed = parseMetaArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(META_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(META_USAGE)
    return 0
  }
  if (!parsed.prefix) {
    console.error('缺少命名空间 prefix')
    console.error(META_USAGE)
    return 2
  }

  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = updateNamespaceMeta({
      prefix: parsed.prefix,
      setsRoot,
      name: parsed.name,
      author: parsed.author,
      license: parsed.license,
      version: parsed.version,
      category: parsed.category,
      tags: parsed.tags,
      clearTags: parsed.clearTags,
      palette: parsed.palette,
    })
    const version = result.manifest.info?.version ?? '-'
    console.log(`[META] ${result.prefix} -> ${displayCliPath(result.manifestPath, baseDir)} (updated: ${result.changes.join(', ')}, version: ${version})`)
    return 0
  }
  catch (error) {
    reportContributeError('更新元数据失败', error)
    return 1
  }
}

function runListCli(argv: string[]): number {
  const parsed = parseListArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(LIST_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(LIST_USAGE)
    return 0
  }

  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const listings = listNamespaces({
      setsRoot,
      prefix: parsed.prefix,
    })
    if (parsed.json) {
      console.log(JSON.stringify({ namespaces: listings }, null, 2))
      return 0
    }
    if (listings.length === 0) {
      console.log(`未找到命名空间（${displayCliPath(setsRoot, baseDir)}）`)
      return 0
    }
    for (const listing of listings) {
      console.log(`[LIST] ${listing.prefix} — ${listing.name} (icons: ${listing.iconCount}, aliases: ${listing.aliasCount}, version: ${listing.version ?? '-'})`)
      if (parsed.prefix !== undefined) {
        for (const icon of listing.icons)
          console.log(`  ${icon}`)
        for (const alias of listing.aliases)
          console.log(`  ${alias.name} -> ${alias.parent} (alias)`)
      }
    }
    return 0
  }
  catch (error) {
    reportContributeError('列出命名空间失败', error)
    return 1
  }
}

function parseAliasArgs(argv: string[]): AliasCliOptions | { error: string } {
  const options: AliasCliOptions = { help: false }
  const positionals: string[] = []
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
    if (!positionalOnly && arg === '--h-flip') {
      options.hFlip = true
      continue
    }
    if (!positionalOnly && arg === '--v-flip') {
      options.vFlip = true
      continue
    }
    if (!positionalOnly && arg === '--hidden') {
      options.hidden = true
      continue
    }
    if (!positionalOnly && (arg === '--sets' || arg.startsWith('--sets='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.setsRoot = result.value
      continue
    }
    if (!positionalOnly && (arg === '--rotate' || arg.startsWith('--rotate='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      const value = Number(result.value)
      if (!Number.isInteger(value) || value < 0 || value > 3)
        return { error: '--rotate 需要 0-3 的整数' }
      options.rotate = value
      continue
    }
    if (!positionalOnly && (arg === '--width' || arg.startsWith('--width='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      const value = Number(result.value)
      if (!Number.isFinite(value) || value <= 0)
        return { error: '--width 需要大于 0 的数字' }
      options.width = value
      continue
    }
    if (!positionalOnly && (arg === '--height' || arg.startsWith('--height='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      const value = Number(result.value)
      if (!Number.isFinite(value) || value <= 0)
        return { error: '--height 需要大于 0 的数字' }
      options.height = value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 3)
    return { error: '参数不足：需要 <prefix> <alias-name> <parent>' }
  if (positionals.length > 3)
    return { error: `多余的参数：${positionals.slice(3).join(' ')}` }
  options.prefix = positionals[0]
  options.aliasName = positionals[1]
  options.parent = positionals[2]
  return options
}

function parseRemoveArgs(argv: string[]): RemoveCliOptions | { error: string } {
  const options: RemoveCliOptions = { force: false, help: false }
  const positionals: string[] = []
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
    if (!positionalOnly && arg === '--force') {
      options.force = true
      continue
    }
    if (!positionalOnly && (arg === '--sets' || arg.startsWith('--sets='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.setsRoot = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 2)
    return { error: '参数不足：需要 <prefix> <name>' }
  if (positionals.length > 2)
    return { error: `多余的参数：${positionals.slice(2).join(' ')}` }
  options.prefix = positionals[0]
  options.name = positionals[1]
  return options
}

function parseMetaArgs(argv: string[]): MetaCliOptions | { error: string } {
  const options: MetaCliOptions = { clearTags: false, help: false }
  const positionals: string[] = []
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
    if (!positionalOnly && arg === '--clear-tags') {
      options.clearTags = true
      continue
    }
    if (!positionalOnly && arg === '--palette') {
      options.palette = true
      continue
    }
    if (!positionalOnly && arg === '--palette-only') {
      options.palette = 'only'
      continue
    }
    if (!positionalOnly && arg === '--no-palette') {
      options.palette = false
      continue
    }
    if (!positionalOnly && (arg === '--sets' || arg.startsWith('--sets='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.setsRoot = result.value
      continue
    }
    if (!positionalOnly && (arg === '--name' || arg.startsWith('--name='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.name = result.value
      continue
    }
    if (!positionalOnly && (arg === '--author' || arg.startsWith('--author='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.author = result.value
      continue
    }
    if (!positionalOnly && (arg === '--license' || arg.startsWith('--license='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.license = result.value
      continue
    }
    if (!positionalOnly && (arg === '--version' || arg.startsWith('--version='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.version = result.value
      continue
    }
    if (!positionalOnly && (arg === '--category' || arg.startsWith('--category='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.category = result.value
      continue
    }
    if (!positionalOnly && (arg === '--tag' || arg.startsWith('--tag='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.tags = options.tags ?? []
      options.tags.push(result.value!)
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length === 0)
    return { error: '缺少命名空间 prefix' }
  if (positionals.length > 1)
    return { error: `多余的参数：${positionals.slice(1).join(' ')}` }
  options.prefix = positionals[0]
  if (options.clearTags && options.tags && options.tags.length > 0)
    return { error: '--clear-tags 不能与 --tag 同时使用' }
  if (
    options.name === undefined
    && options.author === undefined
    && options.license === undefined
    && options.version === undefined
    && options.category === undefined
    && options.tags === undefined
    && !options.clearTags
    && options.palette === undefined
  ) {
    return { error: '至少指定一个要更新的字段（如 --name / --author / --tag / --palette）' }
  }
  return options
}

function parseListArgs(argv: string[]): ListCliOptions | { error: string } {
  const options: ListCliOptions = { json: false, help: false }
  const positionals: string[] = []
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
    if (!positionalOnly && arg === '--json') {
      options.json = true
      continue
    }
    if (!positionalOnly && (arg === '--sets' || arg.startsWith('--sets='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.setsRoot = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length > 1)
    return { error: `多余的参数：${positionals.slice(1).join(' ')}` }
  options.prefix = positionals[0]
  return options
}

function parseValidateArgs(argv: string[]): ValidateCliOptions | { error: string } {
  const options: ValidateCliOptions = {
    paths: [],
    json: false,
    requireContours: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--require-contours') {
      options.requireContours = true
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

interface DerivedCliOptions {
  manifestPath?: string
  outDir: string
  name?: string
  json: boolean
  help: boolean
}

function parseDerivedArgs(argv: string[]): DerivedCliOptions | { error: string } {
  const options: DerivedCliOptions = {
    outDir: 'dist/iconify/derived',
    json: false,
    help: false,
  }
  const positionals: string[] = []
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]!
    if (arg === '-h' || arg === '--help') {
      options.help = true
      continue
    }
    if (arg === '--json') {
      options.json = true
      continue
    }
    if (arg === '--out' || arg === '--name') {
      const value = argv[++index]
      if (!value)
        return { error: `${arg} 缺少参数` }
      if (arg === '--out')
        options.outDir = value
      else
        options.name = value
      continue
    }
    if (arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length === 0)
    return { error: '缺少派生字清单文件路径' }
  if (positionals.length > 1)
    return { error: `多余的参数：${positionals.slice(1).join(' ')}` }
  options.manifestPath = positionals[0]
  return options
}

function runDerivedCli(argv: string[]): number {
  const parsed = parseDerivedArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(DERIVED_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(DERIVED_USAGE)
    return 0
  }
  const baseDir = defaultBaseDir()
  const manifestPath = resolve(baseDir, parsed.manifestPath!)
  const outDir = resolve(baseDir, parsed.outDir)
  try {
    const manifest = readDerivedManifestFile(manifestPath)
    const result = writeDerivedNamespace(manifest, outDir, {
      ...(parsed.name === undefined
        ? {}
        : { name: parsed.name }),
    })
    if (parsed.json) {
      console.log(JSON.stringify({
        prefix: result.namespace.prefix,
        iconCount: Object.keys(result.namespace.artifact.icons).length,
        version: result.namespace.artifact.info?.version ?? null,
        iconifyJson: result.iconifyJsonPath,
        previewJson: result.previewJsonPath,
      }, null, 2))
      return 0
    }
    console.log(`[DERIVED] ${result.namespace.prefix}: ${Object.keys(result.namespace.artifact.icons).length} 个图标 -> ${displayCliPath(result.iconifyJsonPath, baseDir)}`)
    return 0
  }
  catch (error) {
    console.error(`派生字导出失败：${errorMessage(error)}`)
    return 1
  }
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
