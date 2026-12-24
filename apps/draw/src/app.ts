import type { FileHandleLike } from './browser-files.ts'
import type { DrawWorkspaceState } from './workspace.ts'
import { getAttribute, getRootElement } from '@iconsome/svg'
import { openSvgFile, saveSvgFile } from './browser-files.ts'
import {
  createNewWorkspaceState,
  loadWorkspaceSvg,
  markWorkspaceSaved,
  parseViewBox,
  serializeRootElement,
  serializeWorkspace,
  summarizeDocument,
} from './workspace.ts'

type BannerKind = 'info' | 'error'

const SHELL_HTML = `
<div class="draw-app">
  <header class="toolbar">
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">◈</span>
      <span class="brand-name">iconsome <strong>draw</strong></span>
    </div>
    <div class="toolbar-actions" role="toolbar" aria-label="工具栏">
      <button type="button" class="tool-button" data-action="new" title="新建空白图标">新建</button>
      <button type="button" class="tool-button" data-action="open" title="打开本地 SVG（Ctrl/Cmd+O）">打开</button>
      <button type="button" class="tool-button primary" data-action="save" title="保存到本地（Ctrl/Cmd+S）">保存</button>
      <button type="button" class="tool-button" data-action="save-as" title="另存为（Ctrl/Cmd+Shift+S）">另存为</button>
    </div>
    <div class="doc-indicator">
      <span class="doc-name" data-role="doc-name"></span>
      <span class="doc-state" data-role="doc-state"></span>
    </div>
  </header>
  <div class="banner" data-role="banner" role="status" hidden></div>
  <main class="workspace">
    <section class="canvas-panel" aria-label="画布">
      <div class="panel-header">
        <h1 class="panel-title">画布</h1>
        <span class="panel-hint" data-role="canvas-hint"></span>
      </div>
      <div class="canvas-stage">
        <div class="artboard" data-role="artboard"></div>
      </div>
    </section>
    <aside class="properties-panel" aria-label="属性面板">
      <section class="panel-section">
        <h2 class="panel-title">文档</h2>
        <dl class="prop-list" data-role="doc-props"></dl>
      </section>
      <section class="panel-section">
        <h2 class="panel-title">元素属性</h2>
        <div class="empty-state" data-role="element-props">
          <p>未选中元素</p>
          <p class="empty-hint">选中画布中的元素后，在此编辑属性。</p>
        </div>
      </section>
    </aside>
  </main>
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

export function mountDrawApp(root: HTMLElement): DrawApp {
  return new DrawApp(root)
}

export class DrawApp {
  private readonly root: HTMLElement
  private readonly docNameEl: HTMLElement
  private readonly docStateEl: HTMLElement
  private readonly bannerEl: HTMLElement
  private readonly canvasHintEl: HTMLElement
  private readonly artboardEl: HTMLElement
  private readonly stageEl: HTMLElement
  private readonly docPropsEl: HTMLElement
  private readonly confirmEl: HTMLElement
  private readonly resizeObserver: ResizeObserver | null = null

  private state: DrawWorkspaceState = createNewWorkspaceState()
  private fileHandle: FileHandleLike | null = null
  private bannerTimer: number | null = null
  private artboardAspect = 1

  constructor(root: HTMLElement) {
    this.root = root
    root.innerHTML = SHELL_HTML
    this.docNameEl = this.query('[data-role="doc-name"]')
    this.docStateEl = this.query('[data-role="doc-state"]')
    this.bannerEl = this.query('[data-role="banner"]')
    this.canvasHintEl = this.query('[data-role="canvas-hint"]')
    this.artboardEl = this.query('[data-role="artboard"]')
    this.stageEl = this.query('.canvas-stage')
    this.docPropsEl = this.query('[data-role="doc-props"]')
    this.confirmEl = this.query('[data-role="confirm"]')

    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-action]'))
      button.addEventListener('click', () => void this.handleAction(button.dataset.action ?? ''))

    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('beforeunload', this.handleBeforeUnload)
    window.addEventListener('resize', this.handleResize)
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.layoutArtboard())
      this.resizeObserver.observe(this.stageEl)
    }
    this.render()
  }

  async handleNew(): Promise<void> {
    if (!(await this.confirmDiscard()))
      return
    this.fileHandle = null
    this.state = createNewWorkspaceState()
    this.render()
    this.showBanner('已新建空白图标', 'info')
  }

  async handleOpen(): Promise<void> {
    if (!(await this.confirmDiscard()))
      return
    try {
      const opened = await openSvgFile()
      if (!opened)
        return
      const next = loadWorkspaceSvg(opened.text, opened.name)
      this.fileHandle = opened.handle
      this.state = next
      this.render()
      this.showBanner(`已打开 ${next.fileName}`, 'info')
    }
    catch (error) {
      this.showBanner(`打开失败：${errorMessage(error)}`, 'error')
    }
  }

  async handleSave(saveAs: boolean): Promise<void> {
    try {
      const saved = await saveSvgFile({
        text: serializeWorkspace(this.state),
        suggestedName: this.state.fileName,
        handle: saveAs ? null : this.fileHandle,
      })
      if (!saved)
        return
      this.fileHandle = saved.handle
      this.state = markWorkspaceSaved(this.state, saved.name)
      this.render()
      this.showBanner(`已保存 ${this.state.fileName}`, 'info')
    }
    catch (error) {
      this.showBanner(`保存失败：${errorMessage(error)}`, 'error')
    }
  }

  private async handleAction(action: string): Promise<void> {
    switch (action) {
      case 'new':
        await this.handleNew()
        break
      case 'open':
        await this.handleOpen()
        break
      case 'save':
        await this.handleSave(false)
        break
      case 'save-as':
        await this.handleSave(true)
        break
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!(event.metaKey || event.ctrlKey))
      return
    const key = event.key.toLowerCase()
    if (key === 's') {
      event.preventDefault()
      void this.handleSave(event.shiftKey)
    }
    else if (key === 'o') {
      event.preventDefault()
      void this.handleOpen()
    }
  }

  private readonly handleResize = (): void => {
    this.layoutArtboard()
  }

  private readonly handleBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (!this.state.dirty)
      return
    event.preventDefault()
    event.returnValue = ''
  }

  private confirmDiscard(): Promise<boolean> {
    if (!this.state.dirty)
      return Promise.resolve(true)

    const modal = this.confirmEl
    modal.hidden = false
    return new Promise((resolve) => {
      const controller = new AbortController()
      const finish = (result: boolean): void => {
        modal.hidden = true
        controller.abort()
        resolve(result)
      }
      modal.addEventListener('click', (event) => {
        const target = event.target instanceof HTMLElement
          ? event.target.closest<HTMLElement>('[data-confirm]')
          : null
        if (target)
          finish(target.dataset.confirm === 'discard')
      }, { signal: controller.signal })
      window.addEventListener('keydown', (event) => {
        if (event.key === 'Escape')
          finish(false)
      }, { signal: controller.signal })
      this.root.querySelector<HTMLElement>('[data-confirm="cancel"]')?.focus()
    })
  }

  private render(): void {
    this.docNameEl.textContent = this.state.fileName
    this.docStateEl.textContent = this.state.dirty ? '未保存更改' : '无未保存更改'
    this.docStateEl.dataset.dirty = String(this.state.dirty)

    const summary = summarizeDocument(this.state.document)
    const root = getRootElement(this.state.document)
    const viewBox = parseViewBox(getAttribute(root, 'viewBox'))

    this.canvasHintEl.textContent = summary.viewBox
      ? `viewBox ${summary.viewBox}`
      : '未设置 viewBox'
    this.artboardEl.style.aspectRatio = viewBox
      ? `${viewBox.width} / ${viewBox.height}`
      : '1 / 1'
    this.renderArtboard()

    const rows: Array<[string, string]> = [
      ['文件名', this.state.fileName],
      ['viewBox', summary.viewBox ?? '未设置'],
      [
        '尺寸',
        summary.width !== null && summary.height !== null
          ? `${summary.width} × ${summary.height}`
          : '—',
      ],
      [
        '元素数量',
        String(summary.elementCount),
      ],
    ]
    this.docPropsEl.replaceChildren(...rows.flatMap(([label, value]) => {
      const dt = document.createElement('dt')
      dt.textContent = label
      const dd = document.createElement('dd')
      dd.textContent = value
      return [dt, dd]
    }))
  }

  private layoutArtboard(): void {
    const padding = 24
    const availableWidth = Math.max(0, this.stageEl.clientWidth - padding * 2)
    const availableHeight = Math.max(0, this.stageEl.clientHeight - padding * 2)
    if (availableWidth === 0 || availableHeight === 0)
      return

    const aspect = this.artboardAspect > 0
      ? this.artboardAspect
      : 1
    let width = Math.min(availableWidth, availableHeight * aspect, 560)
    let height = width / aspect
    if (height > availableHeight) {
      height = availableHeight
      width = height * aspect
    }
    this.artboardEl.style.width = `${Math.floor(width)}px`
    this.artboardEl.style.height = `${Math.floor(height)}px`
  }

  private renderArtboard(): void {
    const parsed = new DOMParser().parseFromString(serializeRootElement(this.state.document), 'image/svg+xml')
    const svg = parsed.documentElement
    if (svg.nodeName.toLowerCase() !== 'svg')
      return

    for (const node of Array.from(svg.querySelectorAll('script, foreignObject')))
      node.remove()
    for (const element of [
      svg,
      ...Array.from(svg.querySelectorAll('*')),
    ]) {
      for (const attr of Array.from(element.attributes)) {
        if (attr.name.toLowerCase().startsWith('on'))
          element.removeAttribute(attr.name)
      }
    }

    this.artboardEl.replaceChildren(document.importNode(svg, true))
  }

  private showBanner(message: string, kind: BannerKind): void {
    if (this.bannerTimer !== null)
      window.clearTimeout(this.bannerTimer)
    this.bannerEl.hidden = false
    this.bannerEl.dataset.kind = kind
    this.bannerEl.setAttribute('role', kind === 'error'
      ? 'alert'
      : 'status')
    this.bannerEl.textContent = message
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl.hidden = true
      this.bannerTimer = null
    }, kind === 'error'
      ? 8000
      : 4000)
  }

  private query(selector: string): HTMLElement {
    const element = this.root.querySelector<HTMLElement>(selector)
    if (!element)
      throw new Error(`Missing UI element: ${selector}`)
    return element
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error)
}
