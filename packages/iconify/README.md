# @iconsome/iconify

Iconify 命名空间（icon set / `prefix`）的 schema、校验、构建、导出与提交链路。**不依赖任何 UI 框架**，可独立在 CI / CLI 中运行。

- 数据目录：[`sets/`](../../sets/README.md)（目录规范、prefix / 图标命名与冲突规则）
- 依赖：`@iconsome/svg`
- 实现任务：见 milestone **M2** 中 `area: iconify` 的 issue

## Schema 与 API

- 类型：`IconifyJSON`（`IconifyIconSet`）、`IconifyIcon`、`IconifyAlias`、`IconifyInfo`、`IconifyDimensions`
- 常量：`ICONIFY_JSON_FILENAME`、`ICONS_DIRECTORY_NAME`、`PREFIX_PATTERN`、`ICON_NAME_PATTERN`、`RESERVED_PREFIXES`、`RESERVED_ICON_NAMES` 等
- 校验辅助：`validatePrefixName` / `isValidPrefixName`、`validateIconName` / `isValidIconName`、`findDuplicatePrefixes`、`findIconNameConflicts`
- 路径辅助：`getNamespacePaths(prefix, setsRoot?)`
- 示例：`EXAMPLE_ICONIFY_JSON`（与 [`sets/example/iconify.json`](../../sets/example/iconify.json) 保持一致）
