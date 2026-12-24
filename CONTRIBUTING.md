# 贡献指南

## 分支与提交

- `main` 为受保护分支，不直接提交；从 `main` 拉分支：
  - `feat/<slug>`：新功能
  - `fix/<slug>`：修复
  - `docs/<slug>`：文档
  - `chore/<slug>`：工程/杂项
- 提交信息采用 Conventional Commits：`feat(draw): ...`、`fix(iconify): ...`、`docs: ...`
  - scope 用目录名：`svg` / `iconify` / `weave` / `draw` / `compose` / `infra` / `docs`

## 改动边界

- 每个 PR 尽量只影响一个 area；跨包改动请在描述里说明依赖关系。
- 遵守依赖方向（见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）：`apps/*` 之间禁止互相引用，`packages/svg` 不引入业务概念。
- 新增/修改图标数据（`sets/`）时，PR 会触发 `iconify` 校验；请确保图标符合 Iconify 集合规范。

## 提 Issue

- 大功能/里程碑主题用 **Epic** 模板；具体工作项用 **Task** 模板（写明验收标准与依赖）；缺陷用 **Bug** 模板。
- 创建后请挂到对应 milestone 与 Project 看板的 `Area` / `Priority` 字段。

## PR 要求

- 关联对应 issue（`Closes #xx`）。
- 本地至少跑过 `pnpm lint` / `pnpm typecheck` / `pnpm test`（未涉及的脚本会自动跳过）。
- 更新相关文档（`docs/`、包的 `README.md`）。
