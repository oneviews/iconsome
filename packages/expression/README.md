# @iconsome/expression

iconsome 造字表达式语言 v1：AST、解析、规范序列化与确定性 path-only 求值器。

- 依赖：`@iconsome/svg`、`@iconsome/iconify`、`@iconsome/weave`、`@iconsome/lexicon`
- 语法：`prefix:name` 原子；操作使用函数式 n 元调用 `op(arg1, arg2, option=value)`；规范字符串按选项名排序
- 求值输出：`body`（path-only canonical，默认 4 位小数，内部计算使用更高精度减少多次变换误差）、`svg`（独立 SVG）、`width` / `height`、`references`（引用快照）

## 操作

| 操作 | 参数/选项 | 说明 |
|---|---|---|
| `overlay` | ≥2 表达式；`align`（默认 `center`）、`width`/`height` | 有序叠加，保留各子图形样式；画布默认取最大子尺寸 |
| `union` / `intersect` / `subtract` / `xor` | ≥2 表达式；`align`、`width`/`height`、样式属性覆盖（`fill` 等） | 填充 path 几何的 n 元布尔；`subtract` 为首个减去其余；`xor` 为对称差；结果默认继承首个操作数样式并加 `fill-rule="evenodd"` |
| `row` | ≥2 表达式；`gap`、`padding`、`align=top/center/bottom` | 横向排列 |
| `column` | ≥2 表达式；`gap`、`padding`、`align=left/center/right` | 纵向排列 |
| `enclose` | ≥2 表达式；`padding` | 居中包围组合（第一个为外层，后续叠放其中） |
| `mark` | 2 表达式；`anchor`（默认 `top-right`）、`scale` | 指事：将 marker 定位到 base 的语义锚点；若 base 有 lexicon anchors 且不包含指定 anchor 则报错 |
| `transform` | 1 表达式；`scale`/`scaleX`/`scaleY`、`rotate`、`x`、`y`、`flipX`、`flipY`、`pivotX`/`pivotY`（默认画布中心）、`opacity` | 绕 pivot 变换；`opacity` 乘以路径不透明度 |
| `at` | 1 表达式；`x`、`y`、`width`、`height` | 显式平移定位，默认画布在原尺寸上扩展正偏移 |
| `path` | 无位置参数；`d`（必填）、`width`/`height`（默认 24）、受控展示属性 | 原生 path 原子，用于 compose 内联图层/布尔结果的可逆表达式序列化 |
| `outline` | 1 表达式 | 将子图形中的描边路径展开为闭合填充轮廓（SVG Outline Stroke；stroke-only 输出 `fill="currentColor"`，fill+stroke 合并去自交并移除 stroke 属性；无描边路径保持原样；失败抛 `stroke-outline-failed`） |

## 明确边界

- **布尔只支持填充 path**：遇到 `fill="none"` / `transparent` 的描边或空心 path 会抛 `stroke-only-boolean` 错误，不改写为错误的几何；可改用 `overlay`，或先用 `outline(...)` 轮廓化后再参与布尔。
- **限制**：默认最大深度 32、节点 256、参数 32、输入长度 4096、输出尺寸 1024×1024、路径数 256、路径命令数 20000；可通过 `limits` 覆盖。
- **派生表达式**：`definitions` 以 `prefix:name` 为键提供表达式字符串或 AST，支持递归引用与循环检测（`cycle-detected`）。
- **版本快照**：求值结果 `references` 记录实际引用的 `ReferenceSnapshot`（含 namespaceVersion/canonicalName/尺寸）；`diffExpressionReferences(actual, expected)` 可检测版本漂移。
- **错误**：统一抛出 `ExpressionError`，带稳定 `code` 与可选字符偏移。

## API 与 CLI

```ts
import { canonicalizeExpression, evaluateExpression, parseExpression } from '@iconsome/expression'

const ast = parseExpression('row(carbon:checkmark, carbon:favorite, gap=2)')
const result = evaluateExpression(ast, { namespaces, lexicons })
console.log(result.svg, result.references)
```

```sh
pnpm expr eval 'overlay(carbon:checkmark, carbon:favorite)'
pnpm expr eval 'row(carbon:checkmark, carbon:favorite, gap=2)' --sets sets --json
pnpm expr eval 'union(shapes:a, shapes:b, fill="#ff0000")' --out result.svg
pnpm expr eval 'derived:heart-check'              # 自动加载 derived/registry.json（不存在时跳过）
pnpm expr eval 'row(derived:heart-check, carbon:arrow-right, gap=2)' --derived derived/registry.json
```

退出码：`0` 成功；`1` 求值失败；`2` 参数错误。

## 求值缓存（M26）

```ts
import { evaluateExpressionCached, ExpressionCache, expressionCacheKey, namespaceVersionSignature } from '@iconsome/expression'

const cache = new ExpressionCache(64)
const result = evaluateExpressionCached(source, { registry }, cache)
```

- `expressionCacheKey`：基于规范表达式 + 排序后的命名空间版本签名（`prefix@info.version`）的确定性 FNV-1a 64 哈希；同一表达式/字库版本复用结果，字库升级自动失效。
- `ExpressionCache`：有界 LRU 缓存（默认 128），提供 hits/misses/size 统计；`evaluateExpressionCached` 组合两者。
- 派生表达式保存为表达式源（字典引用）而非展开 path，配合缓存形成表达式字典压缩与派生结果缓存。


## 派生字注册表与 CLI（M27）

```ts
import { DerivedRegistry } from '@iconsome/expression'

const registry = new DerivedRegistry('derived')
const record = registry.register('heart-check', 'row(carbon:checkmark, carbon:favorite, gap=2)', {
  namespaces,
  lexicons,
  semantics, // 可选 LexiconGlyph
})
const artifact = registry.toIconifyJSON() // 标准 Iconify JSON
const manifest = registry.toManifest() // iconsome-derived v1 清单
const drift = registry.driftAll({ namespaces, lexicons }) // 基础快照/派生依赖过期检测
```

- `DerivedRegistry`：`fromManifest`/`toManifest`（`derived/registry.json`，`format: "iconsome-derived"`, `formatVersion: 1`）、`register`（表达式 + path-only body/svg + 引用快照 + 依赖 + 可选语义，名称/重复/语义校验，`overwrite`）、`evaluate`（已有派生字作为 definitions 继续参与组合）、`toIconifyJSON`/`toLexicon`、`drift`/`driftAll`（base namespaceVersion 漂移与 derived 表达式哈希漂移）。
- 依赖快照：`references` 记录基础引用 `ReferenceSnapshot`；`dependencies` 记录 base 版本或 derived 表达式哈希；`marked-arrow` 等派生字可在表达式中继续引用其他派生字。
- Node 清单工具 `@iconsome/expression/derived-node`：`loadDerivedRegistryFile`、`writeDerivedRegistryFile`、`loadDerivedRuntime`（供 site/compose 构建生成命名空间、预览、语义与过期元数据）。
- CLI：
  ```sh
  pnpm expr derive heart-check 'row(carbon:checkmark, carbon:favorite, gap=2)' --semantics semantics.json
  pnpm expr derive --check
  pnpm check:derived
  ```
  `expr eval` 默认加载 `derived/registry.json`（不存在时跳过）作为 definitions 与派生语义词典，可用 `--derived <file>` 指定其他清单；`expr derive` 支持引用已有派生字并以其语义锚点校验 `mark`；`DerivedRegistry.evaluate`/`register` 会自动合并派生字语义词典。
  退出码：`0` 成功；`1` 求值/注册/校验失败（含派生字清单过期）；`2` 参数错误。
