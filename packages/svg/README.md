# @iconsome/svg

共用底层：SVG 解析、规范化、序列化与几何/变换基础。纯函数，不包含业务概念，也不依赖其它 workspace 包。

- 使用方：`@iconsome/iconify`、`@iconsome/weave`、`@iconsome/draw`、`@iconsome/compose`
- 实现任务：见 milestone **M1** 中 `area: svg` 的 issue

## API

```ts
import { getRootElement, normalizeSvg, normalizeSvgText, parseSvg, serializeSvg } from '@iconsome/svg'

const doc = parseSvg(source) // SVG 文本 → AST
const root = getRootElement(doc) // 根元素（SvgElement）

const same = serializeSvg(doc) // 默认保留属性顺序、引号、自闭合形式与空白文本节点
const pretty = serializeSvg(doc, {
  indent: 2,
  quote: 'double',
  selfClosing: true,
  trailingNewline: true,
})

const normalized = normalizeSvgText(source, {
  sortAttributes: true,
  removeComments: true,
  removeWhitespace: true,
  xmlDeclaration: false,
  ensureSvgNamespace: true,
  format: { indent: 2 },
})
```

- AST：`SvgDocument.children` 由 `SvgElement | SvgText | SvgComment | SvgCdata | SvgDoctype | SvgProcessingInstruction` 组成；属性以数组保存以保留顺序。
- `parseSvg` 对非法 XML 抛出 `SvgParseError`（包含 `line` / `column` / `offset`）。
- `normalizeSvg` 返回新的 AST 且不修改输入；`normalizeSvgText` 为「解析 → 规范化 → 序列化」的便捷组合。
- 序列化会规范化标签内部空白（属性之间输出单个空格）；元素间的文本/空白节点默认原样保留。
- 纯函数、零外部依赖，可在 Node / CI 中直接运行。
