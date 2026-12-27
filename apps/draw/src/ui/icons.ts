export type DrawUiIconName
  = | 'object'
    | 'node'
    | 'rect'
    | 'ellipse'
    | 'line'
    | 'pen'
    | 'polyline'
    | 'freehand'
    | 'dock'

const ICON_PATHS: Record<DrawUiIconName, string> = {
  object: '<path d="M4 8V4h4"/><path d="M16 4h4v4"/><path d="M20 16v4h-4"/><path d="M8 20H4v-4"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  node: '<path d="M5 19L11 7l8 6"/><circle cx="5" cy="19" r="1.8"/><circle cx="11" cy="7" r="1.8"/><circle cx="19" cy="13" r="1.8"/>',
  rect: '<rect x="4" y="5" width="16" height="14" rx="2"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
  line: '<path d="M5 19L19 5"/>',
  pen: '<path d="M4 20l4.2-1 10-10-3.2-3.2-10 10L4 20z"/><path d="M13.8 6.8l3.4 3.4"/>',
  polyline: '<path d="M4 17l5-7 4.5 3.5L20 6"/>',
  freehand: '<path d="M4 16c2.5-5.5 4.5-7.5 6.5-5.5s2 5 4 3 3-5.5 5.5-4.5"/>',
  dock: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
}

/** Inline stroke icons for draw toolbar/rail (avoids external icon libraries). */
export function renderUiIcon(name: DrawUiIconName): string {
  return `<svg class="ui-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICON_PATHS[name]}</svg>`
}
