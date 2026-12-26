# @iconsome/ui

三应用共享的界面外壳工具（无业务包依赖）：

- `theme`：统一主题偏好 `iconsome-site-theme`（跟随系统 / 浅色 / 深色）与文档应用
- `nav`：三应用切换导航 `renderWorkbenchNav` / `mountWorkbenchNav`
- `styles`：应用切换导航共享样式与单次注入

`apps/*` 不得互相引用；共享界面能力统一放在本包。
