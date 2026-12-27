/** Central canvas region with contextual creation tool options. */
export function renderCanvasPanelHtml(): string {
  return `
    <section class="canvas-panel" aria-label="画布">
      <div class="tool-options" data-role="tool-options" hidden>
        <label class="draw-style-field">
          <span>绘制样式</span>
          <select class="prop-input" data-role="draw-style" aria-label="绘制样式">
            <option value="line">线框（描边）</option>
            <option value="solid">实心（填充）</option>
          </select>
        </label>
        <label class="tool-option-field" data-role="freehand-tolerance-field" hidden>
          <span>手绘容差</span>
          <input class="prop-input" type="number" min="0.1" max="1" step="0.05" value="0.5" data-role="freehand-tolerance" aria-label="手绘容差" />
        </label>
        <span class="tool-options-hint" data-role="tool-options-hint"></span>
      </div>
      <div class="canvas-stage" data-role="stage" tabindex="0" aria-label="图标画布">
        <svg class="viewport-svg" data-role="viewport" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="图标画布"></svg>
      </div>
    </section>`
}
