# @iconsome/lexicon

iconsome 命名空间的**语义词典侧车**（`sets/<prefix>/lexicon.json`）：在不变更 Iconify 标准 JSON 的前提下，为字形提供多义项、多语言标签、角色、锚点与语义关系。

- 依赖：无（纯数据 schema/校验/查询；`@iconsome/lexicon/node` 额外使用 Node 内置模块读取侧车文件）
- 字形层仍是 Iconify 的 `prefix:name` + path-only `body`；语义层为独立 `lexicon.json`，可选存在
- 一个字形可以有多个 `senses`；语义 id 可跨字形复用（多对多）
- 字段：`senses[].id`、`labels`（locale→文本）、`description?`、`roles?`、`tags?`、`related?`；字形级 `roles?`、`anchors?`、`related?`
- 角色白名单：`semantic` / `radical` / `marker` / `component` / `action` / `object` / `symbol`
- 锚点白名单：`center` / `top-left` / `top` / `top-right` / `right` / `bottom-right` / `bottom` / `bottom-left` / `left`

## API

```ts
import {
  findGlyphSemantics,
  semanticsForReference,
  validateNamespaceLexicon,
} from '@iconsome/lexicon'
import { loadSetsLexicons, validateSetsLexicons } from '@iconsome/lexicon/node'

const issues = validateNamespaceLexicon(data, {
  expectedPrefix: 'interface',
  validGlyphs: new Set(['heart', 'home']),
})
const lexicons = loadSetsLexicons('sets')
const semantics = semanticsForReference(lexicons, 'interface:heart')
// semantics.senses / roles / anchors / related / searchText
```

`site` 与 `compose` 的 Vite 插件在构建/开发时调用 `loadSetsLexicons`，非法侧车会使构建失败；`iconify.json` 导出不包含语义字段，保持 Iconify 兼容。
