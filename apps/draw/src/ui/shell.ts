import { renderShortcutHelpHtml } from '../shortcuts.ts'
import { renderCanvasPanelHtml } from './canvas-panel.ts'
import { renderInspectorHtml } from './inspector.ts'
import { renderLeftDockHtml } from './left-dock.ts'
import { renderLeftRailHtml } from './left-rail.ts'
import { renderStatusBarHtml } from './status-bar.ts'
import { renderTopBarHtml } from './top-bar.ts'

/** Four-region draw shell: top bar, left tool rail/dock, canvas, right inspector and bottom status bar. */
export const DRAW_SHELL_HTML = `
<div class="draw-app">${renderTopBarHtml()}
  <main class="workspace" data-role="workspace">${renderLeftRailHtml()}${renderLeftDockHtml()}${renderCanvasPanelHtml()}${renderInspectorHtml()}
  </main>${renderStatusBarHtml()}
  <div class="toast-region" data-role="toast-region" aria-live="polite" aria-atomic="false"></div>
  <div class="draw-tooltip" data-role="draw-tooltip" role="tooltip" aria-hidden="true" hidden></div>
  ${renderShortcutHelpHtml()}
  <div class="modal-backdrop" data-role="confirm" hidden>
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <h2 id="confirm-title" class="modal-title">放弃未保存的更改？</h2>
      <p class="modal-text">当前图标有未保存的更改，继续操作将丢失这些更改。</p>
      <div class="modal-actions">
        <button type="button" class="tool-button" data-confirm="cancel">取消</button>
        <button type="button" class="tool-button danger" data-confirm="discard">放弃更改</button>
      </div>
    </div>
  </div>
</div>
`
