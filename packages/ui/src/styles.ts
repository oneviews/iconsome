export const UI_STYLE_ID = 'iconsome-ui-styles'

export const ICONSOME_UI_CSS = `
.iconsome-app-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.iconsome-app-nav a {
  padding: 5px 10px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
  color: var(--muted, #6b7280);
  text-decoration: none;
  white-space: nowrap;
  border: 1px solid transparent;
  border-radius: 7px;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.iconsome-app-nav a:hover {
  color: var(--text, #1f2328);
  background: var(--surface-muted, #f3f4f6);
}

.iconsome-app-nav a:focus-visible {
  outline: 2px solid var(--accent, #2563eb);
  outline-offset: 1px;
}

.iconsome-app-nav a[aria-current='page'] {
  color: var(--accent-strong, #1d4ed8);
  background: var(--accent-soft, #eff6ff);
  border-color: var(--accent, #2563eb);
}

@media (prefers-reduced-motion: reduce) {
  .iconsome-app-nav a {
    transition: none;
  }
}
`

export function injectUiStyles(doc: Document): void {
  if (doc.getElementById(UI_STYLE_ID))
    return
  const style = doc.createElement('style')
  style.id = UI_STYLE_ID
  style.textContent = ICONSOME_UI_CSS
  doc.head.append(style)
}
