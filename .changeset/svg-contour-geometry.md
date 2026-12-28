---
"@iconsome/svg": minor
"@iconsome/weave": patch
---

M39 轮廓几何基座：将多边形布尔/扁平化/序列化内核从 `@iconsome/weave` 下沉到 `@iconsome/svg`（weave 保留下沉前同名导出兼容）；`@iconsome/svg` 新增 `inspectPathContours`、`hasClosedSubpaths`、`rewindContourShape`、`rewindPathToNonzero`、`orientationFromArea` 等轮廓拓扑、闭合检查与 nonzero 绕向规范化 API（保留曲线命令）。
