import { injectUiStyles } from './styles.ts'

export type WorkbenchAppId = 'site' | 'draw' | 'compose'

export interface WorkbenchAppLink {
  id: WorkbenchAppId
  label: string
  href: string
  description: string
}

export const WORKBENCH_APPS: readonly WorkbenchAppLink[] = [
  {
    id: 'site',
    label: '预览站点',
    href: '/',
    description: '浏览命名空间与图标',
  },
  {
    id: 'draw',
    label: '单图标编辑器',
    href: '/draw/',
    description: '绘制与编辑单个 SVG 图标',
  },
  {
    id: 'compose',
    label: '组合编辑器',
    href: '/compose/',
    description: '组合多个命名空间图标',
  },
]

export function renderWorkbenchNav(current: WorkbenchAppId): string {
  const links = WORKBENCH_APPS.map((app) => {
    const currentAttr = app.id === current
      ? ' aria-current="page"'
      : ''
    return `<a href="${app.href}" title="${app.description}"${currentAttr}>${app.label}</a>`
  }).join('')
  return `<nav class="iconsome-app-nav" aria-label="应用切换">${links}</nav>`
}

export function mountWorkbenchNav(slot: HTMLElement, current: WorkbenchAppId, doc: Document = slot.ownerDocument): void {
  injectUiStyles(doc)
  slot.innerHTML = renderWorkbenchNav(current)
}
