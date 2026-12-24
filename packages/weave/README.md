# @iconsome/weave

功能 ③ 的**组合内核**：命名空间引用解析（`prefix:name`）、组合树/图层与变换模型、矢量合成与布尔运算。

- 依赖：`@iconsome/svg`、`@iconsome/iconify`
- 使用方：`@iconsome/compose`
- 实现任务：见 milestone **M3** 中 `area: weave` 的 issue

## 命名空间引用解析（`prefix:name`）

从内存中的 Iconify 命名空间数据（`@iconsome/iconify` 构建产出的 `iconify.json`）解析 `prefix:name` 引用，返回规范化 body 与独立 SVG，纯函数、无 DOM / 文件系统依赖，可直接在浏览器或 Node 运行。

```ts
import { NamespaceRegistry, parseIconReference, resolveIconReference } from '@iconsome/weave'

const registry = new NamespaceRegistry([exampleNamespace]) // IconifyJSON[] 或 Iterable<IconifyJSON>
const ref = parseIconReference('example:check') // { reference, prefix, name }
const icon = resolveIconReference('example:tick', registry) // 别名解析到 parent，返回 ResolvedIcon
// icon: { body, width, height, left, top, rotate, hFlip, vFlip, hidden, transform, svg, ... }
```

- `ResolvedIcon`：`reference` / `prefix` / `name`（请求名）/ `canonicalName`（实际图标名）/ `isAlias`、`body`、有效 `width` / `height` / `left` / `top`、变换 `rotate`（0–3 个 90° 步进）/ `hFlip` / `vFlip` / `hidden`、`transform`（盒内中心变换字符串，无非默认变换时为 `null`）以及应用变换后的独立 `svg`。
- 别名：`aliases[name].parent` 解析到对应 icon（不支持链式 alias）；`hFlip` / `vFlip` 与父图标做 XOR 组合，`rotate` 相加后对 4 取模；别名可覆盖 `width` / `height` / `left` / `top` 等字段。
- 缺省尺寸：依次取别名 → 图标 → 命名空间 → `DEFAULT_ICON_WIDTH` / `DEFAULT_ICON_HEIGHT`（16×16，遵循 Iconify 默认）；`left` / `top` 缺省为 0。
- 错误类型（均带 `code` 与 `reference`）：
  - `InvalidIconReferenceError`（`invalid-reference`）：格式错误、prefix / 图标名不合法
  - `NamespaceNotFoundError`（`namespace-not-found`）：注册表中没有该 prefix
  - `IconNotFoundError`（`icon-not-found`）：图标不存在或 alias 的 `parent` 缺失
  - `InvalidNamespaceError`（`invalid-namespace`）/ `NamespaceConflictError`（`namespace-conflict`）：注册时 prefix 非法或重复
