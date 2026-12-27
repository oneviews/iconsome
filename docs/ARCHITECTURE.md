# 架构说明

## 三个能力的边界

| 能力 | 是什么 | 不是什么 |
|---|---|---|
| ① 单图标编辑器（`apps/draw`） | 编辑**一个** SVG 图标的节点/路径/属性、画布视图与导出 | 不负责组合多个图标；不管命名空间发布 |
| ② Iconify 命名空间（`packages/iconify` + `sets/`） | 以 **prefix** 为单位的 Iconify icon set：schema、规范化、校验、构建、导出、提交 | 不是 UI 应用；不依赖任何编辑器 |
| ③ 组合编辑器（`apps/compose` + `packages/weave`） | 引用命名空间里 **≥2 个图标**，做图层/变换/矢量合成，产出组合图形 | 不是 ① 的一种模式；不直接编辑单个图标源文件 |

## 包与职责

| 目录 | 包名 | 职责 | 允许依赖 |
|---|---|---|---|
| `packages/svg` | `@iconsome/svg` | SVG 解析、规范化、序列化、几何/变换基础；纯函数、无业务概念 | 无（不依赖其它 workspace 包） |
| `packages/iconify` | `@iconsome/iconify` | Iconify 集合格式读写、命名空间校验、构建、导出、提交 CLI | `svg` |
| `packages/weave` | `@iconsome/weave` | 命名空间引用解析（`prefix:name`）、组合树/图层模型、矢量合成 | `svg`、`iconify` |
| `packages/lexicon` | `@iconsome/lexicon` | 语义词典侧车：多义项、多语言标签、角色、锚点与关系；schema/校验/查询/加载 | 无（不依赖其它 workspace 包；`./node` 使用 Node 内置模块） |
| `packages/expression` | `@iconsome/expression` | 造字表达式语言：AST、parser/serializer、n 元组合求值器、限制与引用快照；派生字注册表/清单与派生导出辅助 | `svg`、`iconify`、`weave`、`lexicon` |
| `packages/ui` | `@iconsome/ui` | 共享界面外壳：主题偏好、应用切换导航与共享样式；无业务包依赖 | 无（不依赖其它 workspace 包） |
| `apps/draw` | `@iconsome/draw` | ① 单图标编辑器的 UI（path-first 编辑、优化导出与只读静态图标浏览） | `svg`、`ui` |
| `apps/compose` | `@iconsome/compose` | ③ 组合编辑器的 UI | `svg`、`iconify`、`weave`、`ui` |
| `apps/site` | `@iconsome/site` | 命名空间静态预览、统一门户与文档站点（构建期读取 `sets/` 与 `derived/registry.json` 预览数据，输出 `/icons/` 静态资源与 `metrics.json`） | `iconify`、`lexicon`、`expression`、`ui` |

依赖方向（只允许自上而下）：

```text
draw ──▶ svg, ui
iconify ──▶ svg
weave ──▶ svg, iconify
expression ──▶ svg, iconify, weave, lexicon
compose ──▶ svg, iconify, weave, lexicon, expression, ui
site ──▶ iconify, lexicon, expression, ui
```

规则：

1. `apps/*` 之间不互相引用；`draw` 不得引入 `weave`/`iconify`。
2. `packages/svg` 不依赖任何 workspace 包，也不出现 icon/namespace/editor 等业务概念。
3. `packages/iconify` 不依赖 UI 框架，保证可在 CI / CLI / 外部贡献者环境独立运行。
4. `packages/weave` 只处理“组合”领域：引用解析、图层/变换、合成；不关心文件系统/UI 状态。
5. `packages/ui` 只提供跨应用界面外壳（主题偏好、应用切换导航、共享样式），不依赖业务包；`apps/*` 仍不得互相 import。
6. `packages/lexicon` 只定义语义元数据与校验/查询，不依赖 UI；`sets/<prefix>/lexicon.json` 为可选侧车，`iconify.json` 保持标准 Iconify 结构。
7. `packages/expression` 只处理声明式造字表达式与 path-only 几何求值，依赖 `svg/iconify/weave/lexicon`，不依赖 UI；描边/空心路径的布尔运算明确拒绝；派生字清单 `derived/registry.json` 与加载器 `./derived-node` 不污染 `sets/`。
8. `apps/site`/`apps/compose` 可读取 `derived/registry.json` 并通过标准 Iconify 命名空间消费派生字；Compose 本地保存的派生字写入同源 localStorage（prefix `local`），站点同源读取并合并预览/语义。
9. `apps/draw` 的优化导出（精度/容差/合并/指标）仅基于 `@iconsome/svg` 纯函数实现，不引入 `@iconsome/iconify`；只读命名空间图标浏览器通过站点同源静态 `/icons/` 资源（`metrics.json` + `<prefix>/<name>.svg`）加载，不直接读取 `sets/` 或写回文件。

## 图标命名空间（`sets/`）

一个命名空间对应一个 Iconify 集合（一个 `prefix`）：

```text
sets/
└── <prefix>/
    ├── iconify.json       # Iconify icon set 格式：prefix / info / icons / aliases ...
    └── icons/*.svg        # 图标源文件（与 iconify.json 中 name 对应）
```

- `iconify.json` 遵循 Iconify 的 icon set JSON 结构（`prefix`、`info`、`icons`、`aliases`、`width`/`height` 等）。
- 缺省尺寸策略、字段要求与校验规则在 `packages/iconify` 的规范文档与校验器中落地（见 roadmap M2）。
- `apps/site` 在开发/构建时调用 `@iconsome/iconify` 的构建 API 生成预览数据并静态展示（见 roadmap M4）。
- 派生字单独存放在 `derived/registry.json`（`iconsome-derived` v1）：规范表达式、解析后的 path-only body/svg、基础引用快照、派生依赖哈希与可选语义记录；可通过 `iconify derived` 导出标准 Iconify JSON，也可作为新字根继续参与表达式组合。

## 演进预案

- 若功能 ② 要开放给外部贡献者或独立发版：`packages/iconify` + `sets/` 可整体迁为独立仓库，`weave`/`compose` 通过它发布的包或 schema 继续工作，无需重写。
- 若功能 ③ 的组合算法规模化：保持 `packages/weave` 独立包即可，不把算法塞进 `apps/compose`。
