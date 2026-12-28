# outline 轮廓化规范与 stroke-to-outline 计划

状态：已完成（Epic [#243](https://github.com/oneviews/iconsome/issues/243)，M39–M42 全部完成）

方向：按图标行业惯例确立 iconsome 的规范资产形态——**outline 图标是闭合填充轮廓（compound path），stroke 只作为创作 / 导入的源形态**；补齐 `stroke → outline` 几何能力并在 draw / compose / expression 显式接入，最后把 `sets/` 与 `derived/registry.json` 迁移为规范轮廓资产。

## 一、术语与行业惯例

| 术语 | 实现形态 | 说明 |
| --- | --- | --- |
| outline（轮廓图标） | 闭合子路径的复合填充 | 外轮廓与内孔分别闭合；`fill-rule="nonzero"` 下内外环绕向相反，或 `fill-rule="evenodd"` 按嵌套奇偶形成孔洞；不使用 `stroke` |
| stroke / line（线性图标） | `fill="none"` + `stroke-*` | 如 Lucide / Tabler / Feather / Heroicons outline；是合法图标风格，但不是 outline 轮廓 |

行业惯例参考：Material Symbols / Material Icons `Outlined`、SF Symbols、Bootstrap Icons、图标字体与多数跨端产物使用闭合填充轮廓；图标字体（TrueType/OpenType）不支持 `stroke` 属性，设计工具（Figma / Illustrator / Inkscape）均提供显式「Outline Stroke / Stroke to Path」操作；Iconify 的 `body` 两种均可承载，但通用分发与几何运算以填充轮廓更稳定。

## 二、规范规则（决策基座）

1. **规范资产 = path-only + 轮廓填充**：正式图标、派生字、发布与字体化产物使用 `<path>` 复合填充，闭合子路径，主题色 `fill="currentColor"`。
2. **绕向约定**：规范默认 `fill-rule="nonzero"`，外轮廓与内孔绕向相反（具体外圈顺时针/逆时针可依目标工具链统一，但必须相反）；`fill-rule="evenodd"` 作为导入/布尔中间结果可接受，在「轮廓规范化 / 发布 / 字体化」时归一化为 `nonzero` 并重排绕向。
3. **stroke 边界**：`stroke` 仍是合法风格（line 图标）与创作/导入形态；draw 钢笔、描边属性、手绘等继续可用。stroke 图标不标注为 outline，不直接参与填充布尔与派生布尔；参与前必须显式轮廓化。
4. **显式转换**：`stroke → outline` 是显式动作/选项（对应 Figma/Illustrator 的 Outline Stroke），不在 canonical 解析阶段静默转换，避免破坏编辑往返与几何保真。
5. **不改变 Iconify 标准 schema**：`iconify.json` 字段保持标准；通用 `@iconsome/iconify` 校验仍接受 stroke（line 风格集合），仓库级 `sets/` 策略要求轮廓化（见 M42）。

## 三、几何与算法边界

- 几何内核归 `@iconsome/svg`（遵循 AGENTS「纯几何工具下沉 `@iconsome/svg`」）；`packages/weave` 只保留组合领域语义，现有多边形布尔/扁平化 API 以再导出或调用方式保持兼容。
- `stroke-to-outline` 输入：路径命令/`d`、`stroke-width`、`stroke-linecap`（butt / round / square）、`stroke-linejoin`（miter / round / bevel）、`stroke-miterlimit`、精度/容差。
- 实现策略：路径扁平化为折线（复用/下沉现有曲线采样与弧转换）→ 生成各线段描边多边形 + 连接（join）与端点（cap）几何 → 多边形布尔并集消除自交 → 输出闭合轮廓；圆角/圆帽以容差可控的折线近似并在输出前做确定性拟合/规范化。
- 限制与错误：`stroke-width <= 0` 或 `stroke="none"`/`transparent` 明确拒绝或返回空结果（按操作语义定）；`url()` 引用颜色拒绝；零长度子路径处理圆帽/方帽；miter 超限按 SVG 规范回退 bevel。

## 四、里程碑与任务

| 里程碑 | 内容 | 验收标准 |
| --- | --- | --- |
| 计划落盘（#244） | 本文件 + ROADMAP / AGENTS / 看板 | 规范、决策、里程碑与依赖清晰 |
| **M39 轮廓几何基座** | 将多边形布尔/扁平化内核下沉 `@iconsome/svg`（weave 保持兼容导出）；实现轮廓展开、嵌套/绕向/闭合检查与 `rewind` 规范化 | 纯函数单测覆盖扁平化、布尔、嵌套孔洞绕向与 evenodd→nonzero 归一化；weave/compose/expression 现有测试不回归 |
| **M40 stroke-to-outline 内核** | 在 `@iconsome/svg` 实现 `expandStrokeToOutline`：开放/闭合路径、butt/round/square cap、miter/round/bevel join、自交并集、零长度与 miter 超限 | 直线/折线/曲线/闭合形状/多子路径在各类 cap/join 组合下输出闭合轮廓，几何误差在容差内，deterministic 单测通过 |
| **M41 编辑器与表达式接入** | expression 新增 `outline(...)` 算子；布尔遇 `fill="none"` 报错提示先 `outline(...)`；compose 提供选中图层轮廓化入口；draw 提供「轮廓化」操作与导出选项（保留 line 导出能力） | draw / compose / expression 可显式轮廓化并进入撤销栈；对描边路径的布尔拒绝信息包含引导；单测与浏览器验证通过 |
| **M42 资产迁移与校验** | `sets/example`、`sets/interface`、`sets/brand` 的描边图标改为闭合轮廓；重生成受影响派生字；更新 CONTRIBUTING-ICONS / sets README / 包 README；仓库级 `validate:sets` 轮廓策略与 docs / metrics 预算 | `sets/` 与 `derived/registry.json` 无 stroke 依赖、`fill-rule`/绕向规范；`pnpm validate:sets`、`pnpm check:derived`、`pnpm metrics:icons` 与全仓构建通过；线上验证通过 |

## 五、依赖关系

- M39 → M40 → M41 → M42 依次推进（M41 依赖 M40 的转换 API；M42 依赖 M41 的轮廓化流程与校验提示）。
- 每个任务独立 issue、分支、PR、changeset 与发布；`sets/**` 变更需走 `iconify` CI job。

## 六、默认决策（实现前可复核）

1. 规范轮廓默认 `nonzero` + 内孔相反绕向；`evenodd` 仅在中间产物保留，发布前归一化。
2. 不在 canonical 解析中自动展开 stroke；由 draw / compose / expression / CLI 显式触发。
3. 通用 `@iconsome/iconify` 保持兼容 stroke 的 line 风格；仓库 `sets/` 通过仓库级策略强制轮廓化，不污染 Iconify 标准 JSON schema。
4. 几何能力不引入第三方依赖，允许把 `weave` 内纯多边形几何下沉到 `@iconsome/svg` 并保留再导出兼容。
