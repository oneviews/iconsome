/** Bottom status bar: mode/hint, cursor coordinates, document summary, view controls and inspector toggle. */
export function renderStatusBarHtml(): string {
  return `
  <footer class="status-bar" aria-label="状态栏">
    <div class="status-group status-left">
      <span class="mode-badge" data-role="mode-badge">整体模式</span>
      <span class="status-hint" data-role="canvas-help"></span>
    </div>
    <div class="status-group status-center" aria-label="光标坐标">
      <span data-role="cursor-coords">x — · y —</span>
    </div>
    <div class="status-group status-right">
      <span class="status-doc" data-role="canvas-hint"></span>
      <span class="status-divider" aria-hidden="true"></span>
      <label class="status-step-field" title="移动最小单位：方向键 = 1×步长，Shift+方向键 = 10×步长；拖拽位移按步长量化，Alt 临时自由移动">
        <span>步长</span>
        <select class="status-select" data-role="move-step" aria-label="移动步长">
          <option value="0.125">0.125</option>
          <option value="0.25">0.25</option>
          <option value="0.5">0.5</option>
          <option value="0.75">0.75</option>
          <option value="1">1</option>
          <option value="custom">自定义…</option>
        </select>
      </label>
      <input class="status-step-input prop-input" type="number" min="0.001" max="10" step="0.001" data-role="move-step-custom" aria-label="自定义移动步长" hidden />
      <span class="status-divider" aria-hidden="true"></span>
      <button type="button" class="status-button is-active" data-view-action="toggle-grid" title="显示/隐藏网格" aria-pressed="true">网格</button>
      <span class="keyline-menu-wrap">
        <button type="button" class="status-button is-active" data-view-action="toggle-keylines" title="显示/隐藏 Material Design 3 keylines 辅助线" aria-pressed="true">辅助线</button>
        <button type="button" class="status-button keyline-menu-trigger" data-action="toggle-keyline-menu" title="辅助线子层设置" aria-label="辅助线子层设置" aria-haspopup="true" aria-expanded="false" aria-controls="draw-keyline-menu">▾</button>
        <div class="menu keyline-menu" id="draw-keyline-menu" data-role="keyline-menu" role="group" aria-label="辅助线子层" hidden>
          <label class="menu-check"><input type="checkbox" data-keyline-layer="liveArea" checked /><span>外框与对角辅助线</span></label>
          <label class="menu-check"><input type="checkbox" data-keyline-layer="shapes" checked /><span>Keyline 形状</span></label>
          <label class="menu-check"><input type="checkbox" data-keyline-layer="centerLines" checked /><span>8 / 12 / 16 网格线</span></label>
          <span class="menu-hint">Material Design 3 keylines · 仅视觉参考</span>
        </div>
      </span>
      <span class="status-divider" aria-hidden="true"></span>
      <button type="button" class="icon-button small" data-view-action="zoom-out" title="缩小（Ctrl/Cmd + -）" aria-label="缩小">−</button>
      <span class="zoom-value" data-role="zoom-value" title="当前缩放">100%</span>
      <button type="button" class="icon-button small" data-view-action="zoom-in" title="放大（Ctrl/Cmd + +）" aria-label="放大">＋</button>
      <button type="button" class="status-button" data-view-action="fit" title="适应画布（Ctrl/Cmd + 0）">适应</button>
      <span class="status-divider" aria-hidden="true"></span>
      <button type="button" class="status-button is-active" data-action="toggle-inspector" aria-label="展开或收起检查器" aria-pressed="true" title="检查器">检查器</button>
    </div>
  </footer>`
}
