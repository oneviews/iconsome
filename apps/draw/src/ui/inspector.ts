const DOCUMENT_SIZE_PRESETS = [16, 24, 32, 48, 64] as const

/** Right inspector: contextual properties, document settings and export preset tabs. */
export function renderInspectorHtml(): string {
  return `
    <aside class="inspector" aria-label="属性检查器">
      <div class="inspector-header">
        <h2 class="panel-title inspector-context" data-role="inspector-context">画布</h2>
        <button type="button" class="icon-button small" data-action="toggle-inspector" aria-label="收起检查器" title="收起检查器">»</button>
      </div>
      <div class="tabs inspector-tabs" role="tablist" aria-label="检查器面板">
        <button type="button" class="tab-button" role="tab" id="inspector-tab-properties" data-inspector-tab="properties" aria-selected="true" aria-controls="inspector-panel-properties">属性</button>
        <button type="button" class="tab-button" role="tab" id="inspector-tab-document" data-inspector-tab="document" aria-selected="false" aria-controls="inspector-panel-document" tabindex="-1">文档</button>
        <button type="button" class="tab-button" role="tab" id="inspector-tab-export" data-inspector-tab="export" aria-selected="false" aria-controls="inspector-panel-export" tabindex="-1">导出</button>
      </div>
      <div class="inspector-body">
        <section class="inspector-panel" id="inspector-panel-properties" data-inspector-panel="properties" role="tabpanel" aria-labelledby="inspector-tab-properties">
          <div data-role="element-props"></div>
          <section class="panel-section" data-role="path-section" hidden>
            <h2 class="panel-title">路径节点</h2>
            <div data-role="path-editor"></div>
          </section>
        </section>
        <section class="inspector-panel" id="inspector-panel-document" data-inspector-panel="document" role="tabpanel" aria-labelledby="inspector-tab-document" hidden>
          <section class="panel-section preview-section">
            <h2 class="panel-title">多尺寸预览</h2>
            <div class="preview-strip" data-role="preview-strip" aria-label="多尺寸预览"></div>
            <label class="export-check"><input type="checkbox" data-role="preview-dark" /> 深色背景预览</label>
          </section>
          <section class="panel-section">
            <h2 class="panel-title">文档</h2>
            <dl class="prop-list" data-role="doc-props"></dl>
          </section>
          <section class="panel-section">
            <h2 class="panel-title">画布尺寸</h2>
            <div class="doc-size-form">
              <label class="doc-size-field"><span>宽</span><input class="prop-input" type="text" inputmode="decimal" data-role="doc-width" aria-label="画布宽度" /></label>
              <label class="doc-size-field"><span>高</span><input class="prop-input" type="text" inputmode="decimal" data-role="doc-height" aria-label="画布高度" /></label>
              <label class="doc-size-field doc-viewbox-field"><span>viewBox</span><input class="prop-input" type="text" data-role="doc-viewbox" aria-label="viewBox" /></label>
              <div class="size-preset-row" role="group" aria-label="尺寸预设">
                ${DOCUMENT_SIZE_PRESETS.map(size => `<button type="button" class="tool-button compact" data-doc-preset="${size}">${size}</button>`).join('')}
              </div>
              <div class="doc-size-actions">
                <button type="button" class="tool-button compact" data-doc-action="center-content">居中内容</button>
                <button type="button" class="tool-button compact" data-doc-action="crop-content">裁切到内容</button>
              </div>
            </div>
          </section>
        </section>
        <section class="inspector-panel" id="inspector-panel-export" data-inspector-panel="export" role="tabpanel" aria-labelledby="inspector-tab-export" hidden>
          <section class="panel-section">
            <h2 class="panel-title">导出预设</h2>
            <div class="export-options" data-role="export-options">
              <label class="prop-field">
                <span class="prop-field-label">档位</span>
                <div class="prop-field-control">
                  <select class="prop-input" data-role="export-mode" aria-label="导出档位">
                    <option value="delivery">优化交付（路径优化）</option>
                    <option value="canonical">规范源码（4 位精度）</option>
                  </select>
                </div>
              </label>
              <label class="prop-field">
                <span class="prop-field-label">尺寸</span>
                <div class="prop-field-control">
                  <select class="prop-input" data-role="export-size" aria-label="导出尺寸预设">
                    <option value="original">原始尺寸</option>
                    <option value="16">16 × 16</option>
                    <option value="24">24 × 24</option>
                    <option value="32">32 × 32</option>
                    <option value="48">48 × 48</option>
                    <option value="64">64 × 64</option>
                  </select>
                </div>
              </label>
              <div class="export-parameter-grid">
                <label class="transform-field"><span>精度</span><select class="prop-input" data-role="export-precision" aria-label="导出精度"><option value="2">2 位</option><option value="4">4 位</option></select></label>
                <label class="transform-field"><span>RDP 容差</span><input class="prop-input" type="number" min="0" step="0.05" value="0.1" data-role="export-tolerance" aria-label="RDP 容差" /></label>
              </div>
              <label class="export-check"><input type="checkbox" data-role="export-merge" checked /> 合并同样式路径</label>
              <label class="export-check"><input type="checkbox" data-role="export-fit" /> 裁剪 viewBox 到内容</label>
              <label class="export-check"><input type="checkbox" data-role="export-outline" /> 导出前轮廓化描边</label>
            </div>
            <dl class="export-metrics" data-role="export-metrics" aria-live="polite"></dl>
            <div class="export-copy-grid" role="group" aria-label="复制导出格式">
              <button type="button" class="tool-button compact" data-copy-export="svg">复制 SVG</button>
              <button type="button" class="tool-button compact" data-copy-export="body">复制 body</button>
              <button type="button" class="tool-button compact" data-copy-export="d">复制 d</button>
              <button type="button" class="tool-button compact" data-copy-export="path">复制 path 片段</button>
              <button type="button" class="tool-button compact" data-copy-export="iconify">复制 Iconify JSON</button>
              <button type="button" class="tool-button compact" data-copy-export="reference">复制引用</button>
            </div>
            <p class="export-cli-hint" data-role="export-cli-hint"></p>
          </section>
          <section class="panel-section source-section" data-role="source-section">
            <div class="source-header">
              <h2 class="panel-title">SVG 源码</h2>
              <span class="source-status" data-role="source-status" aria-live="polite">已与画布同步</span>
            </div>
            <div class="source-editor-frame" data-role="source-editor-frame">
              <pre class="source-highlight" data-role="svg-source-highlight" aria-hidden="true"></pre>
              <textarea class="source-editor" data-role="svg-source" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="soft" aria-label="当前图标可编辑 SVG 源码" placeholder="<svg ...>...</svg>"></textarea>
            </div>
            <p class="source-error" data-role="source-error" role="alert" hidden></p>
            <p class="export-cli-hint source-hint">编辑源码即时应用到画布；画布操作/失焦自动格式化并同步（4 位精度规范源码）。</p>
          </section>
        </section>
      </div>
    </aside>`
}
