import { renderUiIcon } from './icons.ts'

/** Left tool rail: editor modes, creation tools and dock toggle. */
export function renderLeftRailHtml(): string {
  return `
    <nav class="tool-rail" aria-label="编辑模式与绘制工具">
      <div class="rail-group" role="group" aria-label="编辑模式">
        <button type="button" class="rail-button tool-select" data-mode="object" title="整体操作模式（V）：选择元素、移动、变换与对齐" aria-pressed="true">${renderUiIcon('object')}<span>整体</span></button>
        <button type="button" class="rail-button" data-mode="node" title="节点模式（A）：编辑锚点、控制柄、线段与子路径" aria-pressed="false">${renderUiIcon('node')}<span>节点</span></button>
      </div>
      <div class="rail-divider" aria-hidden="true"></div>
      <div class="rail-group" role="group" aria-label="绘制工具">
        <button type="button" class="rail-button" data-tool="rect" title="矩形（R）" aria-pressed="false">${renderUiIcon('rect')}<span>矩形</span></button>
        <button type="button" class="rail-button" data-tool="ellipse" title="圆形/椭圆（E）" aria-pressed="false">${renderUiIcon('ellipse')}<span>椭圆</span></button>
        <button type="button" class="rail-button" data-tool="line" title="线段（L）" aria-pressed="false">${renderUiIcon('line')}<span>线段</span></button>
        <button type="button" class="rail-button" data-tool="pen" title="钢笔（P）：点击加点、拖拽拉曲线手柄、点击起点闭合" aria-pressed="false">${renderUiIcon('pen')}<span>钢笔</span></button>
        <button type="button" class="rail-button" data-tool="polyline" title="折线/多边形（Y）：点击加点、点击起点闭合" aria-pressed="false">${renderUiIcon('polyline')}<span>折线</span></button>
        <button type="button" class="rail-button" data-tool="freehand" title="手绘（B）：自由笔划并拟合平滑曲线" aria-pressed="false">${renderUiIcon('freehand')}<span>手绘</span></button>
      </div>
      <div class="rail-spacer"></div>
      <button type="button" class="rail-button rail-toggle" data-action="toggle-dock" aria-label="展开或收起元素与图标库面板" aria-pressed="true" title="元素与图标库面板">${renderUiIcon('dock')}<span>面板</span></button>
    </nav>`
}
