/** Collapsible left dock: elements list and read-only namespace icon browser. */
export function renderLeftDockHtml(): string {
  return `
    <aside class="left-dock" aria-label="元素与图标库">
      <div class="dock-header">
        <div class="tabs" role="tablist" aria-label="左坞面板">
          <button type="button" class="tab-button" role="tab" id="dock-tab-elements" data-dock-tab="elements" aria-selected="true" aria-controls="dock-panel-elements">元素</button>
          <button type="button" class="tab-button" role="tab" id="dock-tab-icons" data-dock-tab="icons" aria-selected="false" aria-controls="dock-panel-icons" tabindex="-1">图标库</button>
        </div>
        <button type="button" class="icon-button small" data-action="toggle-dock" aria-label="收起左坞" title="收起左坞">«</button>
      </div>
      <div class="dock-panel" id="dock-panel-elements" data-dock-panel="elements" role="tabpanel" aria-labelledby="dock-tab-elements">
        <div class="element-list" data-role="element-list"></div>
      </div>
      <div class="dock-panel" id="dock-panel-icons" data-dock-panel="icons" role="tabpanel" aria-labelledby="dock-tab-icons" hidden>
        <div class="icon-browser" data-role="icon-browser">
          <input class="prop-input" type="search" data-role="icon-browser-filter" placeholder="筛选命名空间或图标" aria-label="筛选命名空间图标" />
          <div class="icon-browser-status" data-role="icon-browser-status"></div>
          <div class="icon-browser-list" data-role="icon-browser-list"></div>
        </div>
      </div>
    </aside>`
}
