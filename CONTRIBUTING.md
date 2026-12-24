# 贡献指南

## 分支与提交

- `main` 为受保护分支：
  - 不能直接 push、force push 或删除，也不允许管理员绕过；
  - 只能通过 PR 合并，要求线性历史（请使用 Squash merge，不要 merge commit）；
  - 必须通过 required status check `check`（lint / typecheck / test / PR 规范检查）。
- 从 `main` 拉分支：
  - `feat/<slug>`：新功能
  - `fix/<slug>`：修复
  - `docs/<slug>`：文档
  - `chore/<slug>`：工程/杂项
- 提交信息与 PR 标题采用 Conventional Commits：`<type>(<scope>): <subject>`
  - `type`：`feat` / `fix` / `docs` / `style` / `refactor` / `perf` / `test` / `build` / `ci` / `chore` / `revert`
  - `scope`（可选；填写时须为以下之一）：`svg` / `iconify` / `weave` / `draw` / `compose` / `infra` / `docs`
  - 破坏性变更在 type 后加 `!`，并在正文用 `BREAKING CHANGE:` 说明
  - 合并时使用 Squash merge，PR 标题即 `main` 上的最终提交信息；CI 会校验 PR 标题符合上述格式

## 改动边界

- 每个 PR 尽量只影响一个 area；跨包改动请在描述里说明依赖关系。
- 遵守依赖方向（见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）：`apps/*` 之间禁止互相引用，`packages/svg` 不引入业务概念。
- 新增/修改图标数据（`sets/`）时，CI 会对 `sets/**` 变更运行 `pnpm validate:sets`（`packages/iconify` 的 `validate` 脚本落地后自动生效）；请确保图标符合 Iconify 集合规范。

## CI 说明

- `push`（`main`）、`pull_request` 与手动触发都会运行 `check` job。
- 按变更路径过滤：仅文档变更（`docs/**`、`*.md`、`LICENSE`）跳过安装与 lint / typecheck / test；`sets/**` 变更运行图标集校验；其余变更运行全部代码检查。
- PR 上还会校验标题符合 Conventional Commits 且描述包含关联 Issue（`Closes #xx`）。

## 提 Issue

- 大功能/里程碑主题用 **Epic** 模板；具体工作项用 **Task** 模板（写明验收标准与依赖）；缺陷用 **Bug** 模板。
- 创建后请挂到对应 milestone 与 Project 看板的 `Area` / `Priority` 字段。

## PR 要求

- 标题符合 Conventional Commits（见上），描述使用 PR 模板并关联对应 issue（`Closes #xx`），这两项由 CI 校验。
- 本地至少跑过 `pnpm lint` / `pnpm typecheck` / `pnpm test`（未涉及的脚本会自动跳过）。
- 更新相关文档（`docs/`、包的 `README.md`）。
- 合并使用 Squash merge（保持线性历史），合并后删除分支。
