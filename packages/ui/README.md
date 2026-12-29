# @iconsome/ui

三应用共享的界面外壳工具（无业务包依赖）：

- `theme`：统一主题偏好 `iconsome-site-theme`（跟随系统 / 浅色 / 深色）与文档应用
- `nav`：三应用切换导航 `renderWorkbenchNav` / `mountWorkbenchNav`
- `styles`：应用切换导航共享样式与单次注入

`apps/*` 不得互相引用；共享界面能力统一放在本包。

## 设计令牌与共享组件（M48）

- `@iconsome/ui/styles.css`（聚合入口）或 `@iconsome/ui/styles/tokens.css` / `base.css` / `components.css` 子路径：Vite 可直接 `import '@iconsome/ui/styles.css'`。
- `tokens.css`：语义化 `--ui-*` 令牌（颜色/字体/字号/间距/圆角/阴影/动效/层级/触控），`:root` 浅色与 `:root[data-theme='dark']` 深色完整覆盖；旧应用变量（`--bg`、`--surface`、`--text`、`--accent` 等）通过别名映射到共享令牌，迁移期兼容。
- `components.css`：无业务依赖的 `.ui-*` 基础组件样式（button / field / input / select / card / badge / chip / empty / skeleton / toast / dialog / tooltip / kbd），仅消费语义令牌。
- `base.css`：`[hidden]` 兜底、`.ui-visually-hidden`、`.ui-kbd`。
- 三应用 `main.ts` 已统一在应用样式前引入 `@iconsome/ui/styles.css`，应用 `styles.css` 不再重复定义根颜色变量。
- 规范见 [docs/UI_UX_DESIGN_PLAN.md](../../docs/UI_UX_DESIGN_PLAN.md) 第二节。

## M52 对比度验收修复

- 浅色 `--ui-color-muted` 调整为 `#5f6672`（白底对比度满足 WCAG AA），深色保持 `#94a3b8`；应用内固定白底/深底区域应使用固定适配颜色而非随主题切换的 muted 令牌。
