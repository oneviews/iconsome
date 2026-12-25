# 贡献指南

## 分支与提交

- `main` 为受保护分支：
  - 不能直接 push、force push 或删除，也不允许管理员绕过；
  - 只能通过 PR 合并，要求线性历史（请使用 Squash merge，不要 merge commit）；
  - 必须通过 required status checks：`check`（lint / typecheck / test / PR 规范检查）与 `iconify`（`sets/**` 变更时运行 `pnpm validate:sets`，未涉及 sets 时按路径过滤跳过并视为通过）。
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

## 版本与变更记录（changesets）

- 影响包代码/行为的 PR（`packages/*`、`apps/*`）请附带 changeset：`pnpm changeset`（或手写 `.changeset/*.md`），选择受影响包与 bump 级别（`patch` / `minor` / `major`）；仅文档/CI 改动可跳过。
- 合并到 `main` 后由 `.github/workflows/release.yml` 使用 changesets 创建/更新 `changeset-release/main` 版本 PR（`chore(release): version packages`）；该 PR 的规范检查会跳过标题/`Closes` 校验，其余 lint / typecheck / test 照常运行。
- 版本 PR 由 `github-actions[bot]` 创建，其 CI 首次运行可能是 `action_required`，需维护者批准（Actions 页面或 `gh api -X POST repos/oneviews/iconsome/actions/runs/<run_id>/approve`）后再等待检查通过合并。
- 版本 PR 合并后自动执行 `pnpm changeset publish` 并打 git tag；本地可用 `pnpm changeset status` 检查待发布 changeset。详见 [AGENTS.md](AGENTS.md)。

## 改动边界

- 每个 PR 尽量只影响一个 area；跨包改动请在描述里说明依赖关系。
- 遵守依赖方向（见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)）：`apps/*` 之间禁止互相引用，`packages/svg` 不引入业务概念。
- 新增/修改图标或新建命名空间请按 [图标与命名空间贡献指南](docs/CONTRIBUTING-ICONS.md) 操作；`sets/**` 变更会由 CI 的 `iconify` job 运行 `pnpm validate:sets`，请确保图标与清单符合 [Iconify 命名空间规范](sets/README.md)。

## CI 说明

- `changes` job 检测变更路径并输出 `code` / `sets` 标记；`check` 与 `iconify` job 复用其结果。
- `check` job：PR 上校验标题符合 Conventional Commits 且描述包含关联 Issue（`Closes #xx`）；代码/配置变更时运行 `pnpm lint` / `pnpm typecheck` / `pnpm test`；仅文档变更（`docs/**`、`*.md`、`LICENSE`）跳过安装与重任务。
- `iconify` job：仅当改动 `sets/**` 时运行 `pnpm validate:sets`（未涉及 sets 的 PR 跳过，不占用 runner）；失败信息包含文件位置、图标名/源文件与错误码。

## 提 Issue

- 大功能/里程碑主题用 **Epic** 模板；具体工作项用 **Task** 模板（写明验收标准与依赖）；缺陷用 **Bug** 模板。
- 创建后请挂到对应 milestone 与 Project 看板的 `Area` / `Priority` 字段。

## PR 要求

- 标题符合 Conventional Commits（见上），描述使用 PR 模板并关联对应 issue（`Closes #xx`），这两项由 CI 校验。
- 本地至少跑过 `pnpm lint` / `pnpm typecheck` / `pnpm test`（未涉及的脚本会自动跳过）。
- 更新相关文档（`docs/`、包的 `README.md`）。
- 合并使用 Squash merge（保持线性历史），合并后删除分支。
