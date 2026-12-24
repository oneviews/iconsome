# sets — Iconify 命名空间

每个子目录是一个 Iconify 图标集合（命名空间），目录名即 `prefix`：

```text
sets/
└── <prefix>/
    ├── iconify.json       # Iconify icon set 格式：prefix / info / icons / aliases ...
    └── icons/*.svg        # 图标源文件
```

- 命名空间由 `packages/iconify` 校验与构建（见 milestone M2）。
- 新增图标 / 新建命名空间请参考贡献指南，PR 会自动触发校验。
