# @iconsome/ui

## 0.3.0

### Minor Changes

- 3857164: 新增 `@iconsome/ui` 语义化设计令牌、明暗主题与 `.ui-*` 共享基础组件样式（`@iconsome/ui/styles.css`），三应用统一引入共享令牌并移除重复的根颜色变量定义。

### Patch Changes

- 60f4616: UI/UX 验收修复：提升浅色 muted 文本对比度，修复 compose ≤900px 顶栏堆叠与 ≤680px 工作区/画布溢出，修正 draw 深色下固定白底预览尺寸标签对比度，并补充验收记录与文档。

## 0.2.1

### Patch Changes

- d1ad2ab: 语义词典与多语义字库：新增 `@iconsome/lexicon`（`sets/<prefix>/lexicon.json` sidecar schema、校验与加载 API）；站点支持语义搜索与详情语义展示；compose 可通过虚拟模块读取语义角色/锚点并支持语义搜索；补充 interface/example 示例侧车。

## 0.2.0

### Minor Changes

- 4ea8ab3: 统一门户导航与主题：新增共享 `@iconsome/ui`（应用切换导航、共享主题偏好与样式），站点首页增加编辑器入口卡片，draw/compose 顶栏接入统一应用切换与主题切换并补齐基础暗色样式。
