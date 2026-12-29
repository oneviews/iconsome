# 贡献图标与命名空间指南

本文说明如何向 `sets/` 新增一个图标、如何新建一个命名空间，以及本地校验、构建与 PR 提交流程。规则细节见 [sets/README.md](../sets/README.md) 与 [packages/iconify/README.md](../packages/iconify/README.md)，通用协作约定见 [CONTRIBUTING.md](../CONTRIBUTING.md)。

## 开始之前

- Node 24、pnpm 10.33.2；首次克隆后运行 `pnpm install`。
- 分支名使用 `feat/<slug>` / `fix/<slug>` / `docs/<slug>` / `chore/<slug>`，提交信息与 PR 标题遵循 Conventional Commits（scope 用 `iconify` 或 `docs`）。
- 不直接提交 `main`；所有改动通过 PR 合并（Squash merge，线性历史）。

常用命令：

| 命令 | 作用 |
|---|---|
| `pnpm validate:sets` | 校验 `sets/` 全部命名空间（与 CI `iconify` job 完全一致） |
| `pnpm sync:sets` | 从 `icons/*.svg` 重新生成并写回 `sets/<prefix>/iconify.json`（body、尺寸、`info.total` / `info.version`） |
| `pnpm build:sets` | 生成可发布产物与预览数据到 `dist/iconify/`（不改源文件） |
| `pnpm iconify init <prefix>` | 创建命名空间脚手架（`iconify.json` + `icons/`），支持 `--name/--author/--license/--category/--tag/--palette/--width/--height` |
| `pnpm iconify add <prefix> <icon-name> <svg-file>` | 规范化 SVG 写入 `icons/<name>.svg` 并同步 `iconify.json`（`--force` 覆盖） |
| `pnpm iconify add <prefix> --from-dir <dir>` / `<name>=<file.svg>...` | 批量添加 SVG（`--force` / `--dry-run` / `--json`，整体原子回滚） |
| `pnpm iconify show <prefix> [name] [--json]` | 查看命名空间或条目详情（lexicon/derived 依赖、校验状态、源路径） |
| `pnpm iconify search [query] [--namespace/--kind/--category/--tag/--palette/--hidden/--limit]` | 使用共享搜索语法跨命名空间检索图标/别名 |
| `pnpm iconify export <prefix> [--out <file>/--bundle --out <dir>]` | 导出标准 Iconify JSON 或 bundle 目录（`--with-lexicon` / `--json`） |
| `pnpm iconify import <prefix> <source> [--mode create|merge|replace]` | 从 Iconify JSON / bundle 目录 / 裸 SVG 目录导入（`--force` / `--dry-run` / `--json`） |
| `pnpm iconify clone <source> <target> [--name/--with-lexicon/--force]` | 复制命名空间到新 prefix（复制 README，可选 lexicon 重写 prefix） |
| `pnpm iconify rename <old> <new> [--update-derived/--force]` | 重命名 prefix 并迁移 manifest/lexicon；derived/lexicon 引用默认保护，显式 `--update-derived` 改写 |
| `pnpm iconify delete <prefix> [--force]` | 删除命名空间（必须显式 `--force`，删除前报告 derived/lexicon 引用） |
| `pnpm iconify edit <prefix> <name> [--rename/--hidden/--rotate/--h-flip/--v-flip/--width/--height/--reset-width/--reset-height]` | 编辑图标/别名元数据或重命名条目（迁移源 SVG、alias parent、lexicon/derived 引用） |
| `pnpm iconify alias <prefix> <alias-name> <parent>` | 添加/更新别名（`--rotate` / `--h-flip` / `--v-flip` / `--hidden` / `--width` / `--height`） |
| `pnpm iconify remove <prefix> <name>` | 移除图标或别名（移除图标需 `--force` 处理依赖别名；不能移除最后一个图标） |
| `pnpm iconify meta <prefix>` | 更新 `info` 元数据（`--name/--author/--author-url/--author-email/--license/--license-spdx/--license-url/--version/--category/--tag/--clear-tags/--samples/--clear-samples/--clear/--width/--height/--palette/--palette-only/--no-palette`） |
| `pnpm iconify list [prefix] [--query/--kind/--category/--tag/--palette/--sort/--json]` | 列出/筛选/排序命名空间概览或指定命名空间的图标/别名 |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | 代码检查（改动 `apps/*`、`packages/*`、配置时运行） |

## 快速开始（CLI）

CLI 会自动完成规范化与清单同步，推荐优先使用（手动流程见下方场景，两者等价）：

```sh
# 1) 在已有命名空间新增图标
git switch main && git pull --ff-only
git switch -c feat/example-frame
pnpm iconify add example frame path/to/frame.svg
pnpm validate:sets
pnpm --filter @iconsome/site dev   # 可选：本地预览新图标

# 2) 新建命名空间并添加首个图标
pnpm iconify init acme --name "Acme" --author "Alice" --license MIT --category General --tag demo
pnpm iconify add acme circle path/to/circle.svg
pnpm iconify alias acme tick circle --rotate 1
pnpm iconify list acme
pnpm validate:sets

# 3) 移除别名/图标（图标被别名引用时加 --force）
pnpm iconify remove acme tick
pnpm iconify remove acme circle --force
pnpm iconify meta acme --name "Acme Pro" --category Interface --tag ui --palette
```

- `init` 创建 `sets/<prefix>/iconify.json`（默认 `24×24`，可用 `--width` / `--height` 指定；空 `icons`）与 `icons/`；空 `icons` 需至少添加一个图标后才能通过 `validate`。
- `add` 会调用构建流程更新 `body`、尺寸覆盖、`info.total` 与 `info.version`；构建失败会回滚源文件，不留下半成品；同名图标需 `--force` 覆盖（保留已有元数据）。
- `alias` / `remove` / `meta` 同样通过构建同步 `iconify.json`，失败回滚源文件与 manifest；`remove` 不允许移除最后一个图标，`alias` 不允许与图标同名或指向不存在的 parent；`meta` 只更新指定的 `info` 字段（`--tag` 替换并按大小写不敏感去重，`--clear-tags` 清空，`--palette` / `--palette-only` / `--no-palette` 设置多色标记）；`list` 可加 `--json` 供脚本消费。
- 批量与迁移（所有写命令支持 `--dry-run` 查看影响、`--json` 机器输出，失败回滚）：
  ```sh
  # 批量添加目录内 SVG；导入/克隆/替换命名空间
  pnpm iconify add acme --from-dir ./svgs --dry-run
  pnpm iconify export acme --bundle --out ./acme-bundle --with-lexicon
  pnpm iconify import acme-copy ./acme-bundle --mode create
  pnpm iconify import acme ./updates.iconify.json --mode merge --force
  pnpm iconify clone acme acme-fork --name "Acme Fork" --with-lexicon
  # 编辑/重命名/删除（rename/edit 遇 derived/lexicon 引用默认拒绝，需显式 --update-derived）
  pnpm iconify edit acme circle --hidden --rotate 1 --dry-run
  pnpm iconify edit acme circle --rename ring
  pnpm iconify rename acme acme-old
  pnpm iconify delete acme-old --dry-run
  pnpm iconify delete acme-old --force
  ```
- 站点侧可在 `#/manage`（本地命名空间管理工作台）创建/导入/编辑/导出命名空间；静态站点不直接写仓库，导出标准 Iconify JSON 后用 `pnpm iconify import <prefix> <file> --mode create|merge` 落库并提交 PR。详见 [docs/NAMESPACE_CRUD_PLAN.md](NAMESPACE_CRUD_PLAN.md) 与 [apps/site/README.md](../apps/site/README.md)。
- 退出码：`0` 成功、`1` 失败（含 `namespace-exists` / `icon-exists` / `icon-conflict` / `alias-conflict` / `parent-not-found` / `alias-dependency` / `last-icon` / `entry-not-found` / `invalid-source` / `build-failed` 等错误码）、`2` 参数错误。

## 场景一：在已有命名空间新增图标

以 `sets/example` 新增 `frame` 为例：

1. 从最新 `main` 拉分支：

   ```sh
   git switch main && git pull --ff-only
   git switch -c feat/example-frame
   ```

2. 新建源文件 `sets/example/icons/frame.svg`（也可直接运行 `pnpm iconify add example frame path/to/frame.svg`，然后跳到第 4 步）。图标名使用小写字母、数字与单个连字符（`^[a-z0-9]+(?:-[a-z0-9]+)*$`，1–64 字符）：

   ```svg
   <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
     <path d="M2 2 H22 V22 H2 Z M7 7 V17 H17 V7 Z" fill="currentColor"/>
   </svg>
   ```

   - 必须包含有效 `viewBox`（宽高 > 0）；主题色使用 `currentColor`，颜色值会被原样保留。
   - **仓库轮廓规范（M42）**：`sets/` 的图标必须是闭合填充轮廓（outline contour）——禁止 `stroke` / `stroke-*` 与 `fill="none"` / `transparent`，所有子路径以 `Z` 闭合；默认 `nonzero` 填充（外轮廓顺时针、内孔逆时针，孔洞绕向相反），不要使用 `fill-rule="evenodd"`。线性描边图标是另一种风格，不属于本仓库 `sets/` 的规范资产；可在 draw 选中元素点「轮廓化」/导出前开启「导出前轮廓化描边」、compose「轮廓化」或 expression `outline(...)` 生成轮廓路径。`pnpm validate:sets` 以 `--require-contours` 强制该策略。
   - **设计标准（M43）**：统一 24×24 画布、2 单位光学轮廓宽度、内容位于 2–22 live area，圆角 / 圆帽 / 圆连接；使用精确圆弧（`A`）与贝塞尔曲线（`C/Q`），不要用密集折线近似圆弧；所有命名空间默认 24×24（多色 `palette` 图标也不使用尺寸覆盖）。
   - 文件需自包含，不要包含 `<script>`、`<foreignObject>`、事件属性、`javascript:` 链接或外部依赖；规范化只接受 path-only 受控 SVG 子集：基础形状/`<g>`/`transform`/内联 style 会转换为 `<path>` 与受控属性，`text`/`use`/`image`/渐变引用等不支持能力会报错；`metadata`/`title`/`desc`/`defs`/注释会移除。
   - 源文件尺寸与命名空间默认尺寸不同（默认 `24×24`）时，构建会自动为新图标写入 `width`/`height` 覆盖；无需手动缩放。

3. 运行同步，把源文件合并进 `iconify.json`（也可在运行前手动写入带 `"body": ""` 的占位条目以附加 `hidden` / `rotate` 等元数据）：

   ```sh
   pnpm sync:sets
   ```

   该命令会：
   - 自动发现 `icons/frame.svg` 并新增 `icons["frame"].body`（规范化标记）；
   - 同步所有图标的 body / 尺寸并重算 `info.total`；`info.version` 缺失时生成确定性的 `0.1.0+<hash>`；
   - 保留已有 `info`、变换属性与 `aliases`。

4. 校验、构建与本地预览站点：

   ```sh
   pnpm validate:sets
   pnpm build:sets   # 可选：检查 dist/iconify/example/preview.json
   pnpm --filter @iconsome/site dev    # 可选：启动本地站点预览新图标（sets/ 变更自动刷新）
   pnpm --filter @iconsome/site build  # 可选：生成纯静态站点到 apps/site/dist/
   ```

5. 提交并开 PR：

   ```sh
   git add sets/example/icons/frame.svg sets/example/iconify.json
   git commit -m "feat(iconify): add example:frame icon"
   git push -u origin feat/example-frame
   ```

   PR 标题示例：`feat(iconify): add example:frame icon`，正文使用 PR 模板并写 `Closes #<issue 号>`。

### 需要别名（alias）或图标元数据时

- 别名不创建 `.svg` 文件：在 `sets/example/iconify.json` 的 `aliases` 中增加条目，`parent` 必须是同命名空间 `icons` 中存在的图标名；再运行 `pnpm sync:sets`：

  ```json
  {
    "aliases": {
      "ring": { "parent": "frame" }
    }
  }
  ```

- 需要 `hidden`、`rotate`、`hFlip`、`vFlip` 等元数据时，先在 `icons` 中写占位条目再同步（body 会由源文件覆盖）：

  ```json
  {
    "icons": {
      "frame": { "body": "", "hidden": true }
    }
  }
  ```

  `icons` 与 `aliases` 名称不能重复；alias 不应有同名 `.svg` 文件。

## 场景二：新建命名空间

以新建 `acme` 为例：

1. 选择 `prefix`：2–32 位小写字母 / 数字 / 单个连字符、以字母开头（`^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$`），不能使用保留前缀（`icons`、`iconify`、`iconsome`、`sets`、`index`、`node_modules`、`test`、`tmp`）；注册到 Iconify 前需确认全局唯一。

2. 创建目录与命名空间清单：

   ```text
   sets/acme/
   ├── iconify.json
   └── icons/
       └── check.svg
   ```

   `sets/acme/iconify.json` 初始内容（`prefix` 必须等于目录名，`width`/`height` 必填）：

   ```json
   {
     "prefix": "acme",
     "info": {
       "name": "Acme Icons",
       "author": { "name": "Your Name" },
       "license": { "title": "MIT", "spdx": "MIT" },
       "category": "General",
       "tags": ["acme"],
       "palette": false
     },
     "width": 24,
     "height": 24,
     "icons": {}
   }
   ```

3. 按「场景一」第 2 步添加 `sets/acme/icons/*.svg` 源文件，然后运行：

   ```sh
   pnpm sync:sets     # 填充 icons[].body、info.total、info.version
   pnpm validate:sets # 应输出 [OK] sets/acme
   pnpm build:sets    # 产出 dist/iconify/acme/{iconify.json,preview.json}
   pnpm --filter @iconsome/site dev  # 可选：在预览站点查看新的命名空间
   ```

4. 按通用 PR 流程提交：commit 信息如 `feat(iconify): add acme icon set`，PR 标题符合 Conventional Commits，正文关联 Issue。

## 图标文件要求

- **命名**：文件名去掉 `.svg` 即图标名，必须符合图标命名规则且不能与 alias 重名；`icons/` 只允许 `.svg` 文件（忽略隐藏文件）。
- **尺寸 / viewBox**：必须有 `viewBox="minX minY width height"` 且宽高 > 0；构建时原点统一为 `0 0`（非零原点自动 translate），`width` / `height` 取 viewBox 尺寸。建议使用 24×24；非 24 尺寸会自动写图标级 `width`/`height` 覆盖。
- **颜色**：规范化不会改色；单色图标使用 `currentColor` 并在 `info.palette` 设为 `false`，多色图标设为 `true` 或 `"only"`。
- **规范化**：输出 path-only canonical body（`<path>` + 受控展示属性白名单 `d/color/fill*/stroke*/opacity/clip-rule`，4 位小数精度）；通用白名单仍保留 `stroke*` 以兼容 line 风格集合，但本仓库 `sets/` 通过 `validate:sets --require-contours` 强制只提交闭合轮廓填充（见上方轮廓规范）。基础形状/`g`/`transform`/内联 style 烘焙或转换；移除 `data-*`、`aria-*`、`id`/`class`/`style`、事件属性、注释、`metadata`/`title`/`desc`/`defs`/`script`/`foreignObject`/动画；不支持可见元素与 `url()` 引用报错；属性排序、双引号、空元素自闭合，保证幂等。详见 [packages/iconify/README.md](../packages/iconify/README.md#svg-规范化规则normalizeiconsvg)。

## 校验与 CI

- **修改 `sets/**` 的 PR**：CI 的 `iconify` job（required check）自动运行 `pnpm validate:sets`（与本地命令一致）；失败时输出 `文件/位置: 消息 [错误码]`，可直接定位到图标名或源文件。
- **修改代码 / 配置的 PR**：CI 的 `check` job 运行 PR 规范检查与 `pnpm lint` / `pnpm typecheck` / `pnpm test`；仅文档变更（`docs/**`、`*.md`、`LICENSE`）会跳过安装与重任务。
- 未修改 `sets/**` 的 PR 不会运行 `iconify` job（路径过滤，不占用额外资源；该 job 被跳过并视为通过，不会阻塞合并）。
- 合并前建议在本地运行与 CI 相同的命令：

  ```sh
  pnpm validate:sets
  pnpm lint && pnpm typecheck && pnpm test   # 改动代码时
  ```

### 常见错误速查

| 错误码 | 常见原因 | 处理 |
|---|---|---|
| `invalid-prefix` / `prefix-mismatch` | 目录名或 `iconify.json` 的 `prefix` 不合法 / 不一致 | 按规则修改目录名与 `prefix` |
| `invalid-icon-name` | 图标/别名不是小写 kebab-case 或为保留名 | 重命名源文件与条目 |
| `duplicate-name` / `duplicate-json-key` / `duplicate-source-file` | icons/aliases 重名、JSON 重复键或源文件名重复 | 删除重复项，确保唯一 |
| `duplicate-info-tag` / `info-total-mismatch` | `info.tags` 重复或 `info.total` 与实际数量不一致 | 去重标签，重算 `pnpm sync:sets` 或用 `pnpm iconify meta` 更新 |
| `missing-source` / `orphan-source` / `alias-source-file` | 图标缺源文件、源文件无对应条目、alias 带了文件 | 补齐/删除文件或更新 `icons`/`aliases` 后执行 `pnpm sync:sets` |
| `invalid-source` | 源 SVG 无 viewBox、空内容、非合法 SVG | 修正 SVG（必须含有效 viewBox 与图形内容） |
| `size-mismatch` / `body-mismatch` | `iconify.json` 与源文件未同步 | 运行 `pnpm sync:sets` 后重新校验 |
| `empty-body` / `invalid-body` / `unsafe-body` | body 为空、非法标记、含 script/事件属性/javascript: 等 | 修正源 SVG 后执行 `pnpm sync:sets` |
| `non-path-body` / `unsupported-body-attribute` / `invalid-path` | body 含非 `<path>` 元素、非白名单属性或非法路径数据 | 修正源 SVG 并重新构建/规范化 |
| `invalid-alias-parent` | alias 的 `parent` 不存在于 icons | 改为已有图标名（不允许指向 alias） |
| `invalid-size` | 缺少 `width`/`height` 或不是正数 | 在 `iconify.json` 顶层声明 24×24 等默认尺寸 |

## 提交与评审

- 提交信息 / PR 标题采用 Conventional Commits（如 `feat(iconify): add ...`、`docs: ...`），scope 用 `iconify` / `docs` 等。
- PR 正文使用 [PR 模板](../.github/PULL_REQUEST_TEMPLATE.md)，包含 `Closes #<issue>`，并勾选自检项。
- 合并使用 Squash merge；合并后删除分支。完整通用规范见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
