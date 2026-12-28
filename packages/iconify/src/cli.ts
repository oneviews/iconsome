#!/usr/bin/env node
import type { BuiltNamespace } from './build.ts'
import type { NamespaceValidationResult, ValidationIssue } from './validate.ts'
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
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
import { editNamespaceEntry } from './edit.ts'
import { exportNamespace, inspectNamespace, searchNamespaceEntries } from './inspect.ts'
import { deleteNamespace, renameNamespace } from './maintain.ts'
import { ICONIFY_JSON_FILENAME } from './schema.ts'
import { matchesSearchTokens, tokenizeSearchQuery } from './search.ts'
import { addIconsBatch, cloneNamespace, importNamespace } from './transfer.ts'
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

const ADD_USAGE = `用法：iconify add <prefix> ( <icon-name> <svg-file> | --from-dir <dir> | <name>=<svg-file>... ) [选项]

将单个或多个 SVG 文件规范化后写入 sets/<prefix>/icons/<name>.svg，并通过构建同步 iconify.json
（body、尺寸覆盖、info.total、info.version）。批量模式整体原子提交，任一失败不留下半成品。

选项：
  --from-dir <dir>  批量导入目录下的 *.svg（文件名去掉 .svg 即图标名）
  --sets <dir>      sets 根目录（默认：sets）
  --force           覆盖已存在的同名图标（保留已有图标元数据）
  --dry-run         只校验与统计，不写入文件
  --json            以 JSON 输出结果
  -h, --help        显示帮助

退出码：
  0  添加/更新成功
  1  添加失败（命名空间或源文件缺失、图标冲突、构建失败等）
  2  参数错误
`

const IMPORT_USAGE = `用法：iconify import <prefix> <source> [选项]

从标准 Iconify JSON 文件、命名空间 bundle 目录（iconify.json + icons/*.svg）或裸 SVG 目录导入命名空间。

选项：
  --sets <dir>       sets 根目录（默认：sets）
  --mode <mode>      create | merge | replace（默认：create；--force 且目标存在时默认 replace）
  --force            覆盖已存在图标/别名或替换已存在命名空间（mode=merge 时仅覆盖冲突条目）
  --dry-run          只校验与统计，不写入目标命名空间
  --json             以 JSON 输出结果
  -h, --help         显示帮助

退出码：
  0  导入成功
  1  导入失败（源缺失/无效、目标冲突、构建失败等）
  2  参数错误
`

const CLONE_USAGE = `用法：iconify clone <source-prefix> <target-prefix> [选项]

将已有命名空间复制为新 prefix（重写 iconify.json 的 prefix，复制图标源文件与可选 lexicon/README）。

选项：
  --sets <dir>        sets 根目录（默认：sets）
  --name <name>       新命名空间显示名称（默认沿用源 info.name）
  --with-lexicon      同时复制并重写 lexicon.json 的 prefix
  --force             目标已存在时替换目标（原子替换）
  --dry-run           只校验与统计，不写入目标命名空间
  --json              以 JSON 输出结果
  -h, --help          显示帮助

退出码：
  0  复制成功
  1  复制失败（源不存在、目标冲突、构建失败等）
  2  参数错误
`

const RENAME_USAGE = `用法：iconify rename <old-prefix> <new-prefix> [选项]

重命名命名空间 prefix：迁移目录、iconify.json 与 lexicon.json（含内部引用）；
遇到 derived/lexicon 外部引用时默认拒绝，需显式 --update-derived 原子改写。

选项：
  --sets <dir>        sets 根目录（默认：sets）
  --derived <file>    derived 清单路径（默认：<sets 同级>/derived/registry.json）
  --update-derived    改写 derived 清单与外部 lexicon 中对旧 prefix 的引用
  --force             目标 prefix 已存在时原子替换目标
  --dry-run           只校验与报告影响，不写入
  --json              以 JSON 输出结果
  -h, --help          显示帮助

退出码：
  0  重命名成功
  1  重命名失败（源不存在、目标冲突、依赖引用未确认、构建失败等）
  2  参数错误
`

const DELETE_USAGE = `用法：iconify delete <prefix> [选项]

删除命名空间目录（iconify.json、icons/、可选 lexicon.json / README.md）；必须显式 --force 确认，
删除前报告 derived/lexicon 依赖引用（--force 不自动修复引用）。

选项：
  --sets <dir>        sets 根目录（默认：sets）
  --derived <file>    derived 清单路径（默认：<sets 同级>/derived/registry.json）
  --force             确认删除（可先用 --dry-run 查看影响）
  --dry-run           只检查与报告影响，不删除
  --json              以 JSON 输出结果
  -h, --help          显示帮助

退出码：
  0  删除成功
  1  删除失败（命名空间不存在、未确认 force、删除失败等）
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
  --sets <dir>        sets 根目录（默认：sets）
  --query <text>      按命名空间元数据搜索（prefix/name/分类/标签/作者；支持 fzf-lite 语法）
  --kind <kind>       指定 prefix 时筛选条目：all | icons | aliases（默认 all）
  --category <cat>    按分类精确筛选（大小写不敏感）
  --tag <tag>         按标签精确筛选（大小写不敏感）
  --palette           仅保留多色命名空间（info.palette 为 true / "only"）
  --sort <field>      排序：prefix | name | icons | aliases | total（默认 prefix；计数降序）
  --json              以 JSON 输出
  -h, --help          显示帮助

退出码：
  0  成功
  1  读取失败（sets/命名空间/清单不存在或无效）
  2  参数错误
`

const SHOW_USAGE = `用法：iconify show <prefix> [name] [选项]

查看命名空间详情，或指定 name 查看一个图标/别名详情（含依赖引用、lexicon 与校验状态）。

选项：
  --sets <dir>        sets 根目录（默认：sets）
  --derived <file>    derived 清单路径（默认：<sets 同级>/derived/registry.json）
  --require-contours  校验时启用 outline 轮廓策略
  --json              以 JSON 输出
  -h, --help          显示帮助

退出码：
  0  成功
  1  读取失败（命名空间/条目不存在或清单无效）
  2  参数错误
`

const SEARCH_USAGE = `用法：iconify search [query] [选项]

跨命名空间搜索图标与别名（共享搜索语法：空格 AND、- / ! 排除、双引号短语、| OR、^ 前缀、$ 后缀）。

选项：
  --sets <dir>        sets 根目录（默认：sets）
  --namespace <p>     限定命名空间 prefix
  --kind <kind>       all | icons | aliases（默认 all）
  --category <cat>    按命名空间分类精确筛选（大小写不敏感）
  --tag <tag>         按命名空间标签精确筛选（大小写不敏感）
  --palette           仅保留多色命名空间（info.palette 为 true / "only"）
  --hidden            仅返回隐藏条目
  --limit <n>         最多返回 n 条（不截断 total 计数）
  --json              以 JSON 输出
  -h, --help          显示帮助

退出码：
  0  成功
  1  读取失败
  2  参数错误
`

const EXPORT_USAGE = `用法：iconify export <prefix> [选项]

导出命名空间为标准 Iconify JSON（默认输出到 stdout），或 --bundle 导出含图标源文件的目录。

选项：
  --sets <dir>        sets 根目录（默认：sets）
  --out <path>        输出文件（默认 stdout）或 --bundle 输出目录（默认：dist/iconify/<prefix>）
  --bundle            输出目录：iconify.json + icons/<name>.svg（+ 可选 lexicon.json）
  --with-lexicon      同时导出 lexicon.json（存在时）
  --json              以 JSON 输出导出摘要（不输出完整 artifact）
  -h, --help          显示帮助

退出码：
  0  导出成功
  1  导出失败（命名空间/清单不存在或构建校验失败）
  2  参数错误
`

const META_USAGE = `用法：iconify meta <prefix> [选项]

更新命名空间 iconify.json 的 info 元数据与默认尺寸并重建清单（不修改图标与别名）。

选项：
  --sets <dir>         sets 根目录（默认：sets）
  --name <name>        更新 info.name
  --author <name>      更新 info.author.name
  --author-url <url>   更新 info.author.url
  --author-email <mail> 更新 info.author.email
  --license <id>       更新 info.license.title / spdx
  --license-spdx <id>  更新 info.license.spdx
  --license-url <url>  更新 info.license.url
  --version <ver>      更新 info.version
  --category <cat>     更新 info.category
  --tag <tag>          替换 info.tags（可重复）
  --clear-tags         清空 info.tags（与 --tag 互斥）
  --samples <a,b>      替换 info.samples（逗号分隔，可重复追加）
  --clear-samples      清空 info.samples
  --clear <fields>     清空字段（逗号分隔：tags,samples,category,author,license,version）
  --width <n>          更新默认 width（大于 0）
  --height <n>         更新默认 height（大于 0）
  --palette            标记为多色（palette: true）
  --palette-only       标记为纯多色（palette: "only"）
  --no-palette         标记为非多色（palette: false）
  -h, --help           显示帮助

退出码：
  0  更新成功
  1  更新失败（命名空间/清单缺失、参数值非法、构建失败等）
  2  参数错误
`

const EDIT_USAGE = `用法：iconify edit <prefix> <name> [选项]

编辑图标/别名的元数据，或重命名条目；重命名图标时同步迁移源文件、alias parent、
lexicon glyph key 与内部引用，遇到 derived/lexicon 外部引用默认拒绝，需显式 --update-derived。

选项：
  --sets <dir>         sets 根目录（默认：sets）
  --rename <new-name>  重命名条目（新名称）
  --hidden / --no-hidden  设置/取消 hidden
  --rotate <0-3>       设置旋转（0-3 个 90° 步进）
  --h-flip / --no-h-flip  设置/取消水平翻转
  --v-flip / --no-v-flip  设置/取消垂直翻转
  --width <n>          设置宽度覆盖（大于 0）
  --height <n>         设置高度覆盖（大于 0）
  --reset-width        移除宽度覆盖
  --reset-height       移除高度覆盖
  --derived <file>     derived 清单路径（默认：<sets 同级>/derived/registry.json）
  --update-derived     改写 derived/lexicon 中对旧引用的引用
  --dry-run            只校验与统计，不写入
  --json               以 JSON 输出结果
  -h, --help           显示帮助

退出码：
  0  编辑成功
  1  编辑失败（条目不存在、名称冲突、依赖引用未确认、构建失败等）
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
      iconify add <prefix> ( <icon-name> <svg-file> | --from-dir <dir> | <name>=<svg-file>... ) [选项]
      iconify import <prefix> <source> [选项]
      iconify clone <source-prefix> <target-prefix> [选项]
      iconify rename <old-prefix> <new-prefix> [选项]
      iconify delete <prefix> [选项]
      iconify alias <prefix> <alias-name> <parent> [选项]
      iconify remove <prefix> <name> [选项]
      iconify meta <prefix> [选项]
      iconify edit <prefix> <name> [选项]
      iconify list [prefix] [选项]
      iconify show <prefix> [name] [选项]
      iconify search [query] [选项]
      iconify export <prefix> [选项]
      iconify derived <manifest-file> [选项]

可用命令：
  validate  校验命名空间（默认命令；详见 iconify validate --help）
  build     构建命名空间产物与预览数据（详见 iconify build --help）
  init      创建命名空间脚手架（详见 iconify init --help）
  add       添加/替换图标源文件并同步 iconify.json（详见 iconify add --help）
  import    从 Iconify JSON / bundle / SVG 目录导入命名空间（详见 iconify import --help）
  clone     复制命名空间到新 prefix（详见 iconify clone --help）
  rename    重命名命名空间 prefix 并处理依赖引用（详见 iconify rename --help）
  delete    删除命名空间目录（详见 iconify delete --help）
  alias     添加/更新别名（详见 iconify alias --help）
  remove    移除图标或别名（详见 iconify remove --help）
  meta      更新命名空间 info 元数据与默认尺寸（详见 iconify meta --help）
  edit      编辑图标/别名元数据或重命名条目（详见 iconify edit --help）
  list      列出命名空间与条目（详见 iconify list --help）
  show      查看命名空间或条目详情（详见 iconify show --help）
  search    跨命名空间搜索图标与别名（详见 iconify search --help）
  export    导出标准 Iconify JSON 或 bundle 目录（详见 iconify export --help）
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
  fromDir?: string
  entries?: Array<{ name: string, file: string }>
  setsRoot?: string
  force: boolean
  dryRun: boolean
  json: boolean
  help: boolean
}

interface ImportCliOptions {
  prefix?: string
  source?: string
  setsRoot?: string
  mode?: 'create' | 'merge' | 'replace'
  force: boolean
  dryRun: boolean
  json: boolean
  help: boolean
}

interface CloneCliOptions {
  sourcePrefix?: string
  targetPrefix?: string
  setsRoot?: string
  name?: string
  withLexicon: boolean
  force: boolean
  dryRun: boolean
  json: boolean
  help: boolean
}

interface RenameCliOptions {
  prefix?: string
  newPrefix?: string
  setsRoot?: string
  derivedManifestPath?: string
  updateDerived: boolean
  force: boolean
  dryRun: boolean
  json: boolean
  help: boolean
}

interface DeleteCliOptions {
  prefix?: string
  setsRoot?: string
  derivedManifestPath?: string
  force: boolean
  dryRun: boolean
  json: boolean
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
  authorUrl?: string
  authorEmail?: string
  license?: string
  licenseSpdx?: string
  licenseUrl?: string
  version?: string
  category?: string
  tags?: string[]
  clearTags: boolean
  samples?: string[]
  clearSamples: boolean
  clearFields?: string[]
  width?: number
  height?: number
  palette?: boolean | 'only'
  help: boolean
}

interface EditCliOptions {
  prefix?: string
  name?: string
  setsRoot?: string
  patch: import('./namespace.ts').NamespaceEntryPatch
  derivedManifestPath?: string
  updateDerived: boolean
  dryRun: boolean
  json: boolean
  help: boolean
}

interface ListCliOptions {
  prefix?: string
  setsRoot?: string
  query?: string
  kind: 'all' | 'icons' | 'aliases'
  category?: string
  tag?: string
  palette: boolean
  sort: 'prefix' | 'name' | 'icons' | 'aliases' | 'total'
  json: boolean
  help: boolean
}

interface ShowCliOptions {
  prefix?: string
  name?: string
  setsRoot?: string
  derivedManifestPath?: string
  requireContours: boolean
  json: boolean
  help: boolean
}

interface SearchCliOptions {
  query: string
  setsRoot?: string
  namespace?: string
  kind: 'all' | 'icons' | 'aliases'
  category?: string
  tag?: string
  palette: boolean
  hidden: boolean
  limit?: number
  json: boolean
  help: boolean
}

interface ExportCliOptions {
  prefix?: string
  setsRoot?: string
  out?: string
  bundle: boolean
  withLexicon: boolean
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
  if (first === 'import')
    return runImportCli(rest)
  if (first === 'clone')
    return runCloneCli(rest)
  if (first === 'rename')
    return runRenameCli(rest)
  if (first === 'delete')
    return runDeleteCli(rest)
  if (first === 'alias')
    return runAliasCli(rest)
  if (first === 'remove')
    return runRemoveCli(rest)
  if (first === 'meta')
    return runMetaCli(rest)
  if (first === 'edit')
    return runEditCli(rest)
  if (first === 'list')
    return runListCli(rest)
  if (first === 'show')
    return runShowCli(rest)
  if (first === 'search')
    return runSearchCli(rest)
  if (first === 'export')
    return runExportCli(rest)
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
    const written = writeBuiltNamespaces(built, { outDir, writeSources: parsed.write, source: 'builtin' })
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
  if (!parsed.prefix) {
    console.error('缺少命名空间 prefix')
    console.error(ADD_USAGE)
    return 2
  }

  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const batchMode = parsed.fromDir !== undefined || parsed.entries !== undefined || parsed.dryRun || parsed.json
    if (batchMode) {
      let icons: Array<{ name: string, svgPath: string }>
      if (parsed.fromDir !== undefined) {
        const directory = resolve(baseDir, parsed.fromDir)
        if (!existsSync(directory) || !statSync(directory).isDirectory()) {
          console.error(`添加图标失败：${parsed.fromDir} 不是目录`)
          return 1
        }
        icons = readdirSync(directory, { withFileTypes: true })
          .filter(entry => entry.isFile() && !entry.name.startsWith('.') && entry.name.toLowerCase().endsWith('.svg'))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(entry => ({
            name: entry.name.slice(0, -'.svg'.length),
            svgPath: join(directory, entry.name),
          }))
        if (icons.length === 0) {
          console.error(`添加图标失败：目录中没有 SVG 文件（${parsed.fromDir}）`)
          return 1
        }
      }
      else if (parsed.entries !== undefined) {
        icons = parsed.entries.map(entry => ({
          name: entry.name,
          svgPath: resolve(baseDir, entry.file),
        }))
      }
      else {
        icons = [
          {
            name: parsed.iconName!,
            svgPath: parsed.svgPath!,
          },
        ]
      }
      const result = addIconsBatch({
        prefix: parsed.prefix,
        setsRoot,
        icons,
        force: parsed.force,
        dryRun: parsed.dryRun,
      })
      if (parsed.json) {
        console.log(JSON.stringify(result, null, 2))
        return 0
      }
      const label = result.dryRun ? '[DRY-RUN]' : '[BATCH]'
      for (const name of result.added)
        console.log(`[ADDED] ${result.prefix}:${name}`)
      for (const name of result.updated)
        console.log(`[UPDATED] ${result.prefix}:${name}`)
      console.log(`${label} ${result.prefix}（新增 ${result.added.length}，更新 ${result.updated.length}，icons: ${result.iconCount}, aliases: ${result.aliasCount}, version: ${result.version ?? '-'}）`)
      return 0
    }

    if (!parsed.iconName || !parsed.svgPath) {
      console.error('参数不足：需要 <prefix> <icon-name> <svg-file>')
      console.error(ADD_USAGE)
      return 2
    }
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

function runImportCli(argv: string[]): number {
  const parsed = parseImportArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(IMPORT_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(IMPORT_USAGE)
    return 0
  }
  if (!parsed.prefix || !parsed.source) {
    console.error('参数不足：需要 <prefix> <source>')
    console.error(IMPORT_USAGE)
    return 2
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = importNamespace({
      prefix: parsed.prefix,
      sourcePath: resolve(baseDir, parsed.source),
      setsRoot,
      ...(parsed.mode !== undefined
        ? { mode: parsed.mode }
        : {}),
      force: parsed.force,
      dryRun: parsed.dryRun,
    })
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    const label = result.dryRun ? '[DRY-RUN]' : '[IMPORTED]'
    console.log(`${label} ${result.prefix} <- ${displayCliPath(result.sourcePath, baseDir)} (source: ${result.sourceKind}, mode: ${result.mode}, icons: +${result.addedIcons.length} ~${result.updatedIcons.length} skip ${result.skippedIcons.length}, aliases: +${result.addedAliases.length} ~${result.updatedAliases.length} skip ${result.skippedAliases.length}, version: ${result.version ?? '-'})`)
    if (result.lexiconCopied)
      console.log('  lexicon.json 已复制并重写 prefix')
    for (const conflict of result.conflicts)
      console.log(`  conflict ${conflict.kind} ${conflict.name} (${conflict.reason})`)
    return 0
  }
  catch (error) {
    reportContributeError('导入失败', error)
    return 1
  }
}

function runCloneCli(argv: string[]): number {
  const parsed = parseCloneArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(CLONE_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(CLONE_USAGE)
    return 0
  }
  if (!parsed.sourcePrefix || !parsed.targetPrefix) {
    console.error('参数不足：需要 <source-prefix> <target-prefix>')
    console.error(CLONE_USAGE)
    return 2
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = cloneNamespace({
      sourcePrefix: parsed.sourcePrefix,
      targetPrefix: parsed.targetPrefix,
      setsRoot,
      ...(parsed.name !== undefined
        ? { name: parsed.name }
        : {}),
      withLexicon: parsed.withLexicon,
      force: parsed.force,
      dryRun: parsed.dryRun,
    })
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    const label = result.dryRun ? '[DRY-RUN]' : '[CLONED]'
    console.log(`${label} ${result.sourcePrefix} -> ${result.targetPrefix} (${displayCliPath(result.directory, baseDir)}, icons: ${result.iconCount}, aliases: ${result.aliasCount}, lexicon: ${result.lexiconCopied ? 'copied' : 'skipped'}, readme: ${result.readmeCopied ? 'copied' : 'skipped'}, version: ${result.version ?? '-'})`)
    return 0
  }
  catch (error) {
    reportContributeError('复制命名空间失败', error)
    return 1
  }
}

function runRenameCli(argv: string[]): number {
  const parsed = parseRenameArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(RENAME_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(RENAME_USAGE)
    return 0
  }
  if (!parsed.prefix || !parsed.newPrefix) {
    console.error('参数不足：需要 <old-prefix> <new-prefix>')
    console.error(RENAME_USAGE)
    return 2
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  const derivedManifestPath = parsed.derivedManifestPath
    ? resolve(baseDir, parsed.derivedManifestPath)
    : undefined
  try {
    const result = renameNamespace({
      prefix: parsed.prefix,
      newPrefix: parsed.newPrefix,
      setsRoot,
      ...(derivedManifestPath !== undefined
        ? { derivedManifestPath }
        : {}),
      updateDerived: parsed.updateDerived,
      force: parsed.force,
      dryRun: parsed.dryRun,
    })
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    const label = result.dryRun ? '[DRY-RUN]' : '[RENAMED]'
    console.log(`${label} ${result.oldPrefix} -> ${result.newPrefix} (${displayCliPath(result.directory, baseDir)}, icons: ${result.iconCount}, aliases: ${result.aliasCount}, lexicon: ${result.lexiconRenamed ? 'renamed' : 'none'}, version: ${result.version ?? '-'})`)
    if (result.derivedReferences.length > 0)
      console.log(`  derived refs: ${result.derivedReferences.join(', ')} (${result.updatedDerived ? 'rewritten' : 'not rewritten'})`)
    if (result.lexiconReferences.length > 0) {
      console.log(`  lexicon refs: ${result.lexiconReferences.join(', ')} (${result.updatedLexicons.length > 0
        ? `rewritten in ${result.updatedLexicons.join(', ')}`
        : 'not rewritten'})`)
    }
    return 0
  }
  catch (error) {
    reportContributeError('重命名失败', error)
    return 1
  }
}

function runDeleteCli(argv: string[]): number {
  const parsed = parseDeleteArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(DELETE_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(DELETE_USAGE)
    return 0
  }
  if (!parsed.prefix) {
    console.error('缺少命名空间 prefix')
    console.error(DELETE_USAGE)
    return 2
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  const derivedManifestPath = parsed.derivedManifestPath
    ? resolve(baseDir, parsed.derivedManifestPath)
    : undefined
  try {
    const result = deleteNamespace({
      prefix: parsed.prefix,
      setsRoot,
      ...(derivedManifestPath !== undefined
        ? { derivedManifestPath }
        : {}),
      force: parsed.force,
      dryRun: parsed.dryRun,
    })
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    const label = result.dryRun ? '[DRY-RUN]' : '[DELETED]'
    console.log(`${label} ${result.prefix} (${displayCliPath(result.directory, baseDir)})`)
    if (result.derivedReferences.length > 0)
      console.log(`  warning stale derived refs: ${result.derivedReferences.join(', ')}`)
    if (result.lexiconReferences.length > 0)
      console.log(`  warning stale lexicon refs: ${result.lexiconReferences.join(', ')}`)
    return 0
  }
  catch (error) {
    reportContributeError('删除失败', error)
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
  const options: AddCliOptions = {
    force: false,
    dryRun: false,
    json: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--dry-run') {
      options.dryRun = true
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
    if (!positionalOnly && (arg === '--from-dir' || arg.startsWith('--from-dir='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.fromDir = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (options.fromDir !== undefined) {
    if (positionals.length === 0)
      return { error: '缺少命名空间 prefix' }
    if (positionals.length > 1)
      return { error: `--from-dir 模式不接受额外位置参数：${positionals.slice(1).join(' ')}` }
    options.prefix = positionals[0]
    return options
  }
  if (positionals.length === 0)
    return { error: '缺少命名空间 prefix' }
  options.prefix = positionals[0]
  const rest = positionals.slice(1)
  if (rest.length >= 1 && rest.every(item => item.includes('='))) {
    const entries: Array<{ name: string, file: string }> = []
    for (const item of rest) {
      const equals = item.indexOf('=')
      const name = item.slice(0, equals).trim()
      const file = item.slice(equals + 1).trim()
      if (!name || !file)
        return { error: `无效的 name=file.svg 参数："${item}"` }
      entries.push({ name, file })
    }
    options.entries = entries
    return options
  }
  if (positionals.length < 3)
    return { error: '参数不足：需要 <prefix> <icon-name> <svg-file>' }
  if (positionals.length > 3)
    return { error: `多余的参数：${positionals.slice(3).join(' ')}` }
  options.iconName = positionals[1]
  options.svgPath = positionals[2]
  return options
}

function parseImportArgs(argv: string[]): ImportCliOptions | { error: string } {
  const options: ImportCliOptions = {
    force: false,
    dryRun: false,
    json: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--dry-run') {
      options.dryRun = true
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
    if (!positionalOnly && (arg === '--mode' || arg.startsWith('--mode='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      if (result.value !== 'create' && result.value !== 'merge' && result.value !== 'replace')
        return { error: '--mode 只能是 create | merge | replace' }
      options.mode = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 2)
    return { error: '参数不足：需要 <prefix> <source>' }
  if (positionals.length > 2)
    return { error: `多余的参数：${positionals.slice(2).join(' ')}` }
  options.prefix = positionals[0]
  options.source = positionals[1]
  return options
}

function parseCloneArgs(argv: string[]): CloneCliOptions | { error: string } {
  const options: CloneCliOptions = {
    withLexicon: false,
    force: false,
    dryRun: false,
    json: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--with-lexicon') {
      options.withLexicon = true
      continue
    }
    if (!positionalOnly && arg === '--force') {
      options.force = true
      continue
    }
    if (!positionalOnly && arg === '--dry-run') {
      options.dryRun = true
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
    if (!positionalOnly && (arg === '--name' || arg.startsWith('--name='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.name = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 2)
    return { error: '参数不足：需要 <source-prefix> <target-prefix>' }
  if (positionals.length > 2)
    return { error: `多余的参数：${positionals.slice(2).join(' ')}` }
  options.sourcePrefix = positionals[0]
  options.targetPrefix = positionals[1]
  return options
}

function parseRenameArgs(argv: string[]): RenameCliOptions | { error: string } {
  const options: RenameCliOptions = {
    updateDerived: false,
    force: false,
    dryRun: false,
    json: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--update-derived') {
      options.updateDerived = true
      continue
    }
    if (!positionalOnly && arg === '--force') {
      options.force = true
      continue
    }
    if (!positionalOnly && arg === '--dry-run') {
      options.dryRun = true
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
    if (!positionalOnly && (arg === '--derived' || arg.startsWith('--derived='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.derivedManifestPath = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 2)
    return { error: '参数不足：需要 <old-prefix> <new-prefix>' }
  if (positionals.length > 2)
    return { error: `多余的参数：${positionals.slice(2).join(' ')}` }
  options.prefix = positionals[0]
  options.newPrefix = positionals[1]
  return options
}

function parseDeleteArgs(argv: string[]): DeleteCliOptions | { error: string } {
  const options: DeleteCliOptions = {
    force: false,
    dryRun: false,
    json: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--dry-run') {
      options.dryRun = true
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
    if (!positionalOnly && (arg === '--derived' || arg.startsWith('--derived='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.derivedManifestPath = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 1)
    return { error: '缺少命名空间 prefix' }
  if (positionals.length > 1)
    return { error: `多余的参数：${positionals.slice(1).join(' ')}` }
  options.prefix = positionals[0]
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
      authorUrl: parsed.authorUrl,
      authorEmail: parsed.authorEmail,
      license: parsed.license,
      licenseSpdx: parsed.licenseSpdx,
      licenseUrl: parsed.licenseUrl,
      version: parsed.version,
      category: parsed.category,
      tags: parsed.tags,
      clearTags: parsed.clearTags,
      samples: parsed.samples,
      clearSamples: parsed.clearSamples,
      clearFields: parsed.clearFields,
      width: parsed.width,
      height: parsed.height,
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

function runEditCli(argv: string[]): number {
  const parsed = parseEditArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(EDIT_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(EDIT_USAGE)
    return 0
  }
  if (!parsed.prefix || !parsed.name) {
    console.error('参数不足：需要 <prefix> <name>')
    console.error(EDIT_USAGE)
    return 2
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  const derivedManifestPath = parsed.derivedManifestPath
    ? resolve(baseDir, parsed.derivedManifestPath)
    : undefined
  try {
    const result = editNamespaceEntry({
      prefix: parsed.prefix,
      name: parsed.name,
      setsRoot,
      patch: parsed.patch,
      ...(derivedManifestPath !== undefined
        ? { derivedManifestPath }
        : {}),
      updateDerived: parsed.updateDerived,
      dryRun: parsed.dryRun,
    })
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    const label = result.dryRun ? '[DRY-RUN]' : '[EDITED]'
    const nameText = result.previousName === result.name
      ? `${result.prefix}:${result.name}`
      : `${result.prefix}:${result.previousName} -> ${result.prefix}:${result.name}`
    console.log(`${label} ${nameText} (${result.kind}, changes: ${result.changes.join(', ') || '-'}, iconCount: ${result.iconCount}, aliasCount: ${result.aliasCount}, version: ${result.version ?? '-'})`)
    if (result.updatedAliases.length > 0)
      console.log(`  updated alias parents: ${result.updatedAliases.join(', ')}`)
    if (result.updatedDerived)
      console.log('  derived/lexicon references rewritten')
    if (result.updatedLexicons.length > 0)
      console.log(`  updated external lexicons: ${result.updatedLexicons.join(', ')}`)
    if (result.lexiconUpdated)
      console.log('  own lexicon glyph/refs migrated')
    return 0
  }
  catch (error) {
    reportContributeError('编辑条目失败', error)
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
    const tokens = tokenizeSearchQuery(parsed.query ?? '')
    let listings = listNamespaces({
      setsRoot,
      prefix: parsed.prefix,
    })
    const categoryFilter = parsed.category?.trim().toLowerCase()
    const tagFilter = parsed.tag?.trim().toLowerCase()
    listings = listings.filter((listing) => {
      if (categoryFilter && (listing.category ?? '').trim().toLowerCase() !== categoryFilter)
        return false
      if (tagFilter && !listing.tags.some(tag => tag.trim().toLowerCase() === tagFilter))
        return false
      if (parsed.palette && !(listing.palette === true || listing.palette === 'only'))
        return false
      if (tokens.length === 0)
        return true
      const haystack = [
        listing.prefix,
        listing.name,
        listing.category ?? '',
        listing.tags.join(' '),
        listing.authors.join(' '),
      ].join(' ').toLowerCase()
      return matchesSearchTokens(haystack, tokens)
    })
    listings.sort((a, b) => compareListListings(a, b, parsed.sort))

    const visibleListings = parsed.prefix !== undefined
      ? listings.map(listing => filterListingByKind(listing, parsed.kind))
      : listings
    if (parsed.json) {
      console.log(JSON.stringify({ namespaces: visibleListings }, null, 2))
      return 0
    }
    if (visibleListings.length === 0) {
      console.log(`未找到命名空间（${displayCliPath(setsRoot, baseDir)}）`)
      return 0
    }
    for (const listing of visibleListings) {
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

function compareListListings(
  a: { prefix: string, name: string, iconCount: number, aliasCount: number, total: number },
  b: { prefix: string, name: string, iconCount: number, aliasCount: number, total: number },
  sort: ListCliOptions['sort'],
): number {
  if (sort === 'name') {
    const byName = a.name.localeCompare(b.name)
    return byName !== 0
      ? byName
      : a.prefix.localeCompare(b.prefix)
  }
  if (sort === 'icons')
    return b.iconCount - a.iconCount || a.prefix.localeCompare(b.prefix)
  if (sort === 'aliases')
    return b.aliasCount - a.aliasCount || a.prefix.localeCompare(b.prefix)
  if (sort === 'total')
    return b.total - a.total || a.prefix.localeCompare(b.prefix)
  return a.prefix.localeCompare(b.prefix)
}

function filterListingByKind(
  listing: ReturnType<typeof listNamespaces>[number],
  kind: 'all' | 'icons' | 'aliases',
): ReturnType<typeof listNamespaces>[number] {
  if (kind === 'all')
    return listing
  if (kind === 'icons')
    return { ...listing, aliases: [] }
  return { ...listing, icons: [] }
}

function runShowCli(argv: string[]): number {
  const parsed = parseShowArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(SHOW_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(SHOW_USAGE)
    return 0
  }
  if (!parsed.prefix) {
    console.error('缺少命名空间 prefix')
    console.error(SHOW_USAGE)
    return 2
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  const derivedManifestPath = parsed.derivedManifestPath
    ? resolve(baseDir, parsed.derivedManifestPath)
    : undefined
  try {
    const result = inspectNamespace({
      prefix: parsed.prefix,
      name: parsed.name,
      setsRoot,
      displayPath: parsed.prefix,
      derivedManifestPath,
      requireContours: parsed.requireContours,
    })
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    if (result.kind === 'entry') {
      console.log(`[SHOW] ${result.reference} (${result.entryKind}, ${result.width}×${result.height}${result.hidden ? ', hidden' : ''})`)
      if (result.parent)
        console.log(`  parent: ${result.parent}`)
      if (result.aliases.length > 0)
        console.log(`  aliases: ${result.aliases.join(', ')}`)
      console.log(`  manifest: ${displayCliPath(result.manifestPath, baseDir)}`)
      if (result.sourcePath)
        console.log(`  source: ${displayCliPath(result.sourcePath, baseDir)}`)
      console.log(`  lexicon: ${result.lexicon.present
        ? displayCliPath(result.lexicon.path ?? '', baseDir)
        : '-'}`)
      console.log(`  derived refs: ${result.dependencies.derivedReferences.length > 0
        ? result.dependencies.derivedReferences.join(', ')
        : '-'}`)
      console.log(`  lexicon refs: ${result.dependencies.lexiconReferences.length > 0
        ? result.dependencies.lexiconReferences.join(', ')
        : '-'}`)
      console.log(`  validation: ${result.validation.valid
        ? 'valid'
        : `invalid (${result.validation.issues.length})`}`)
      return 0
    }
    console.log(`[SHOW] ${result.prefix} — ${result.name} (version: ${result.version ?? '-'}, icons: ${result.iconCount}, aliases: ${result.aliasCount}, size: ${result.width}×${result.height})`)
    console.log(`  directory: ${displayCliPath(result.directory, baseDir)}`)
    console.log(`  lexicon: ${result.lexicon.present
      ? displayCliPath(result.lexicon.path ?? '', baseDir)
      : '-'}`)
    console.log(`  derived refs: ${result.dependencies.derivedReferences.length > 0
      ? result.dependencies.derivedReferences.join(', ')
      : '-'}`)
    console.log(`  lexicon refs: ${result.dependencies.lexiconReferences.length > 0
      ? result.dependencies.lexiconReferences.join(', ')
      : '-'}`)
    console.log(`  validation: ${result.validation.valid
      ? 'valid'
      : `invalid (${result.validation.issues.length})`}`)
    for (const entry of result.entries) {
      console.log(`  ${entry.name}${entry.kind === 'alias'
        ? ` -> ${entry.parent} (alias)`
        : ''} (${entry.width}×${entry.height}${entry.hidden ? ', hidden' : ''})`)
    }
    return 0
  }
  catch (error) {
    console.error(`查看命名空间失败：${errorMessage(error)}`)
    return 1
  }
}

function runSearchCli(argv: string[]): number {
  const parsed = parseSearchArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(SEARCH_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(SEARCH_USAGE)
    return 0
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = searchNamespaceEntries({
      setsRoot,
      query: parsed.query,
      namespace: parsed.namespace,
      kind: parsed.kind,
      category: parsed.category,
      tag: parsed.tag,
      ...(parsed.palette
        ? { palette: true }
        : {}),
      ...(parsed.hidden
        ? { hidden: true }
        : {}),
      ...(parsed.limit !== undefined
        ? { limit: parsed.limit }
        : {}),
    })
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2))
      return 0
    }
    if (result.entries.length === 0) {
      console.log(`没有匹配的图标（total: ${result.total}）`)
      return 0
    }
    for (const entry of result.entries) {
      console.log(`${entry.reference}${entry.kind === 'alias'
        ? ` -> ${entry.parent} (alias)`
        : ''}${entry.hidden ? ' (hidden)' : ''}`)
    }
    console.log(`匹配 ${result.entries.length} / ${result.total} 个条目`)
    return 0
  }
  catch (error) {
    console.error(`搜索失败：${errorMessage(error)}`)
    return 1
  }
}

function runExportCli(argv: string[]): number {
  const parsed = parseExportArgs(argv)
  if ('error' in parsed) {
    console.error(parsed.error)
    console.error(EXPORT_USAGE)
    return 2
  }
  if (parsed.help) {
    console.log(EXPORT_USAGE)
    return 0
  }
  if (!parsed.prefix) {
    console.error('缺少命名空间 prefix')
    console.error(EXPORT_USAGE)
    return 2
  }
  const baseDir = defaultBaseDir()
  const setsRoot = parsed.setsRoot
    ? resolve(baseDir, parsed.setsRoot)
    : DEFAULT_SETS_PATH
  try {
    const result = exportNamespace({
      prefix: parsed.prefix,
      setsRoot,
      displayPath: parsed.prefix,
      withLexicon: parsed.withLexicon,
    })
    if (parsed.bundle) {
      const outDir = resolve(baseDir, parsed.out ?? join('dist', 'iconify', parsed.prefix))
      mkdirSync(outDir, { recursive: true })
      const iconifyPath = join(outDir, 'iconify.json')
      writeFileSync(iconifyPath, result.iconifyJson)
      const iconsDirectory = join(outDir, 'icons')
      mkdirSync(iconsDirectory, { recursive: true })
      for (const [fileName, content] of Object.entries(result.sourceFiles))
        writeFileSync(join(iconsDirectory, fileName), content)
      const files = [
        iconifyPath,
        ...Object.keys(result.sourceFiles).map(name => join(iconsDirectory, name)),
      ]
      if (result.lexiconJson !== null) {
        const lexiconPath = join(outDir, 'lexicon.json')
        writeFileSync(lexiconPath, result.lexiconJson)
        files.push(lexiconPath)
      }
      if (parsed.json) {
        console.log(JSON.stringify({
          prefix: result.prefix,
          mode: 'bundle',
          out: outDir,
          iconCount: Object.keys(result.artifact.icons).length,
          aliasCount: Object.keys(result.artifact.aliases ?? {}).length,
          files,
        }, null, 2))
        return 0
      }
      console.log(`[EXPORT] ${result.prefix} bundle -> ${displayCliPath(outDir, baseDir)} (icons: ${Object.keys(result.artifact.icons).length}, files: ${files.length})`)
      return 0
    }
    if (parsed.out === undefined && !parsed.json) {
      console.log(result.iconifyJson.trimEnd())
      return 0
    }
    let outPath: string | null = null
    if (parsed.out !== undefined) {
      outPath = resolve(baseDir, parsed.out)
      mkdirSync(dirname(outPath), { recursive: true })
      writeFileSync(outPath, result.iconifyJson)
    }
    if (parsed.json) {
      console.log(JSON.stringify({
        prefix: result.prefix,
        mode: 'json',
        out: outPath,
        iconCount: Object.keys(result.artifact.icons).length,
        aliasCount: Object.keys(result.artifact.aliases ?? {}).length,
        version: result.artifact.info?.version ?? null,
        files: outPath
          ? [outPath]
          : [],
      }, null, 2))
      return 0
    }
    console.log(`[EXPORT] ${result.prefix} -> ${displayCliPath(outPath!, baseDir)} (icons: ${Object.keys(result.artifact.icons).length}, aliases: ${Object.keys(result.artifact.aliases ?? {}).length})`)
    return 0
  }
  catch (error) {
    console.error(`导出失败：${errorMessage(error)}`)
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
  const options: MetaCliOptions = { clearTags: false, clearSamples: false, help: false }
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
    if (!positionalOnly && arg === '--clear-samples') {
      options.clearSamples = true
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
    const optionValue = (name: string): string | null | undefined => {
      if (arg !== `--${name}` && !arg.startsWith(`--${name}=`))
        return undefined
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return null
      i = result.nextIndex
      return result.value
    }
    const value = optionValue('sets')
    if (value !== undefined) {
      if (value === null)
        return { error: '--sets 需要一个参数值' }
      options.setsRoot = value
      continue
    }
    let matchedOption = false
    for (const [flag, key] of [
      ['name', 'name'],
      ['author', 'author'],
      ['author-url', 'authorUrl'],
      ['author-email', 'authorEmail'],
      ['license', 'license'],
      ['license-spdx', 'licenseSpdx'],
      ['license-url', 'licenseUrl'],
      ['version', 'version'],
      ['category', 'category'],
    ] as const) {
      const found = optionValue(flag)
      if (found === undefined)
        continue
      if (found === null)
        return { error: `--${flag} 需要一个参数值` }
      const record = options as unknown as Record<string, unknown>
      record[key] = found
      matchedOption = true
      break
    }
    if (matchedOption)
      continue
    const tag = optionValue('tag')
    if (tag !== undefined) {
      if (tag === null)
        return { error: '--tag 需要一个参数值' }
      options.tags = options.tags ?? []
      options.tags.push(tag)
      continue
    }
    const samples = optionValue('samples')
    if (samples !== undefined) {
      if (samples === null)
        return { error: '--samples 需要一个参数值' }
      options.samples = options.samples ?? []
      for (const item of samples.split(','))
        options.samples.push(item.trim())
      continue
    }
    const clear = optionValue('clear')
    if (clear !== undefined) {
      if (clear === null)
        return { error: '--clear 需要一个参数值' }
      options.clearFields = clear.split(',').map(item => item.trim()).filter(Boolean)
      continue
    }
    let matchedDimension = false
    for (const [flag, key] of [
      ['width', 'width'],
      ['height', 'height'],
    ] as const) {
      const found = optionValue(flag)
      if (found === undefined)
        continue
      if (found === null)
        return { error: `--${flag} 需要一个参数值` }
      const numeric = Number(found)
      if (!Number.isFinite(numeric) || numeric <= 0)
        return { error: `--${flag} 必须是大于 0 的数字` }
      options[key] = numeric
      matchedDimension = true
      break
    }
    if (matchedDimension)
      continue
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
  if (options.clearSamples && options.samples && options.samples.length > 0)
    return { error: '--clear-samples 不能与 --samples 同时使用' }
  if (
    options.name === undefined
    && options.author === undefined
    && options.authorUrl === undefined
    && options.authorEmail === undefined
    && options.license === undefined
    && options.licenseSpdx === undefined
    && options.licenseUrl === undefined
    && options.version === undefined
    && options.category === undefined
    && options.tags === undefined
    && !options.clearTags
    && options.samples === undefined
    && !options.clearSamples
    && options.clearFields === undefined
    && options.width === undefined
    && options.height === undefined
    && options.palette === undefined
  ) {
    return { error: '至少指定一个要更新的字段（如 --name / --author / --tag / --width）' }
  }
  return options
}

function parseEditArgs(argv: string[]): EditCliOptions | { error: string } {
  const options: EditCliOptions = {
    patch: {},
    updateDerived: false,
    dryRun: false,
    json: false,
    help: false,
  }
  const positionals: string[] = []
  let positionalOnly = false
  const setBoolean = (key: 'hidden' | 'hFlip' | 'vFlip', value: boolean): void => {
    if (options.patch[key] !== undefined)
      return
    options.patch[key] = value
  }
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
    if (!positionalOnly && arg === '--update-derived') {
      options.updateDerived = true
      continue
    }
    if (!positionalOnly && arg === '--dry-run') {
      options.dryRun = true
      continue
    }
    if (!positionalOnly && arg === '--json') {
      options.json = true
      continue
    }
    if (!positionalOnly && arg === '--hidden') {
      setBoolean('hidden', true)
      continue
    }
    if (!positionalOnly && arg === '--no-hidden') {
      setBoolean('hidden', false)
      continue
    }
    if (!positionalOnly && arg === '--h-flip') {
      setBoolean('hFlip', true)
      continue
    }
    if (!positionalOnly && arg === '--no-h-flip') {
      setBoolean('hFlip', false)
      continue
    }
    if (!positionalOnly && arg === '--v-flip') {
      setBoolean('vFlip', true)
      continue
    }
    if (!positionalOnly && arg === '--no-v-flip') {
      setBoolean('vFlip', false)
      continue
    }
    if (!positionalOnly && arg === '--reset-width') {
      options.patch.width = null
      continue
    }
    if (!positionalOnly && arg === '--reset-height') {
      options.patch.height = null
      continue
    }
    const optionValue = (name: string): string | null | undefined => {
      if (arg !== `--${name}` && !arg.startsWith(`--${name}=`))
        return undefined
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return null
      i = result.nextIndex
      return result.value
    }
    const sets = optionValue('sets')
    if (sets !== undefined) {
      if (sets === null)
        return { error: '--sets 需要一个参数值' }
      options.setsRoot = sets
      continue
    }
    const derived = optionValue('derived')
    if (derived !== undefined) {
      if (derived === null)
        return { error: '--derived 需要一个参数值' }
      options.derivedManifestPath = derived
      continue
    }
    const rename = optionValue('rename')
    if (rename !== undefined) {
      if (rename === null)
        return { error: '--rename 需要一个参数值' }
      options.patch.rename = rename
      continue
    }
    const rotate = optionValue('rotate')
    if (rotate !== undefined) {
      if (rotate === null)
        return { error: '--rotate 需要一个参数值' }
      const numeric = Number(rotate)
      if (!Number.isInteger(numeric) || numeric < 0 || numeric > 3)
        return { error: '--rotate 必须是 0-3 的整数' }
      options.patch.rotate = numeric
      continue
    }
    let matchedDimension = false
    for (const [flag, key] of [
      ['width', 'width'],
      ['height', 'height'],
    ] as const) {
      const found = optionValue(flag)
      if (found === undefined)
        continue
      if (found === null)
        return { error: `--${flag} 需要一个参数值` }
      const numeric = Number(found)
      if (!Number.isFinite(numeric) || numeric <= 0)
        return { error: `--${flag} 必须是大于 0 的数字` }
      options.patch[key] = numeric
      matchedDimension = true
      break
    }
    if (matchedDimension)
      continue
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
  if (Object.keys(options.patch).length === 0)
    return { error: '至少指定一个要更新的字段或 --rename' }
  return options
}

function parseListArgs(argv: string[]): ListCliOptions | { error: string } {
  const options: ListCliOptions = {
    kind: 'all',
    palette: false,
    sort: 'prefix',
    json: false,
    help: false,
  }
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
    if (!positionalOnly && (arg === '--query' || arg.startsWith('--query='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.query = result.value
      continue
    }
    if (!positionalOnly && (arg === '--kind' || arg.startsWith('--kind='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      if (result.value !== 'all' && result.value !== 'icons' && result.value !== 'aliases')
        return { error: '--kind 只能是 all | icons | aliases' }
      options.kind = result.value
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
      options.tag = result.value
      continue
    }
    if (!positionalOnly && (arg === '--sort' || arg.startsWith('--sort='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      if (result.value !== 'prefix' && result.value !== 'name' && result.value !== 'icons' && result.value !== 'aliases' && result.value !== 'total')
        return { error: '--sort 只能是 prefix | name | icons | aliases | total' }
      options.sort = result.value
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

function parseShowArgs(argv: string[]): ShowCliOptions | { error: string } {
  const options: ShowCliOptions = { requireContours: false, json: false, help: false }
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
    if (!positionalOnly && arg === '--require-contours') {
      options.requireContours = true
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
    if (!positionalOnly && (arg === '--derived' || arg.startsWith('--derived='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.derivedManifestPath = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 1)
    return { error: '缺少命名空间 prefix' }
  if (positionals.length > 2)
    return { error: `多余的参数：${positionals.slice(2).join(' ')}` }
  options.prefix = positionals[0]
  options.name = positionals[1]
  return options
}

function parseSearchArgs(argv: string[]): SearchCliOptions | { error: string } {
  const options: SearchCliOptions = {
    query: '',
    kind: 'all',
    palette: false,
    hidden: false,
    json: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--palette') {
      options.palette = true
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
    if (!positionalOnly && (arg === '--namespace' || arg.startsWith('--namespace='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.namespace = result.value
      continue
    }
    if (!positionalOnly && (arg === '--kind' || arg.startsWith('--kind='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      if (result.value !== 'all' && result.value !== 'icons' && result.value !== 'aliases')
        return { error: '--kind 只能是 all | icons | aliases' }
      options.kind = result.value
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
      options.tag = result.value
      continue
    }
    if (!positionalOnly && (arg === '--limit' || arg.startsWith('--limit='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      const value = Number(result.value)
      if (!Number.isInteger(value) || value < 0)
        return { error: `--limit 必须是非负整数，收到 "${result.value}"` }
      options.limit = value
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
  options.query = positionals[0] ?? ''
  return options
}

function parseExportArgs(argv: string[]): ExportCliOptions | { error: string } {
  const options: ExportCliOptions = {
    bundle: false,
    withLexicon: false,
    json: false,
    help: false,
  }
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
    if (!positionalOnly && arg === '--bundle') {
      options.bundle = true
      continue
    }
    if (!positionalOnly && arg === '--with-lexicon') {
      options.withLexicon = true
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
    if (!positionalOnly && (arg === '--out' || arg.startsWith('--out='))) {
      const result = readOptionValue(arg, argv, i)
      if (result.error)
        return { error: result.error }
      i = result.nextIndex
      options.out = result.value
      continue
    }
    if (!positionalOnly && arg.startsWith('-'))
      return { error: `未知选项：${arg}` }
    positionals.push(arg)
  }
  if (options.help)
    return options
  if (positionals.length < 1)
    return { error: '缺少命名空间 prefix' }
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
