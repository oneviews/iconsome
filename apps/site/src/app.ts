import type { PreviewNamespace } from '@iconsome/iconify/preview'
import type { RelationIndex } from '@iconsome/iconify/relation-types'
import type { IconifyAlias, IconifyIcon, IconifyInfo, IconifyJSON } from '@iconsome/iconify/schema'
import type { GlyphSemantics, NamespaceLexicon } from '@iconsome/lexicon'
import type { CollectionIndex } from './collection-metadata.ts'
import type { GraphViewHandle } from './graph.ts'
import type { LocalNamespaceRecord, LocalNamespacesStorage } from './local-namespaces.ts'
import type { RelationEngine } from './relations.ts'
import type { SiteRoute, SiteRouteQuery } from './routes.ts'
import type { SiteData, SiteDerivedGlyph, SiteIcon, SiteIconKind, SiteNamespace, SiteNamespaceSort, SiteNamespaceSource, SitePaletteFilter, SitePreviewNamespace } from './site-data.ts'
import {
  NamespaceOperationError,
  parseNamespaceJson,
  removeNamespaceEntry,
  serializeNamespaceJson,
  setNamespaceIcon,
  updateNamespaceEntry,
  updateNamespaceManifestMeta,
  upsertNamespaceAlias,
  validateIconifyData,
} from '@iconsome/iconify/namespace'
import { applySiteThemeToDocument, mountWorkbenchNav } from '@iconsome/ui'
import {
  buildCollectionAssetPath,
  buildComposeEditorPath,
  buildDrawEditorPath,
  buildIconAssetPath,
  buildIconDownloadName,
  buildNamespaceAssetPath,
  buildNamespaceDownloadName,
  buildRelationAssetPath,
  buildVersionedAssetPath,
  resolveSiteAssetUrl,
} from './assets.ts'
import { buildCollectionIndex, parseCollectionMetadata, resolveCollectionVariant } from './collection-metadata.ts'
import {
  createLocalNamespaceRecord,
  previewsFromLocalRecords,
  removeLocalNamespaceRecord,
  saveLocalNamespaces,
  sourcesForPrefixes,
  upsertLocalNamespaceRecord,
  validateLocalNamespacePrefix,
} from './local-namespaces.ts'
import {
  formatSitePreviewSize,
  loadSitePreviewSize,
  parseSitePreviewSize,
  saveSitePreviewSize,
  SITE_PREVIEW_SIZES,
} from './preview.ts'
import { buildSiteHash, parseSiteHash } from './routes.ts'
import {
  buildSiteData,
  canOpenIconInDraw,
  canUseIconInCompose,
  findNamespace,
  findSiteIcon,
  listSiteCategories,
  listSiteLicenses,
  listSiteTags,
  searchSiteIcons,
  sortSiteNamespaces,
} from './site-data.ts'
import { buildIconifyHtmlSnippet, buildIconJsonSnippet } from './snippets.ts'
import {
  loadSiteThemePreference,
  nextSiteThemePreference,
  resolveSiteTheme,
  saveSiteThemePreference,
  siteThemeLabel,
} from './theme.ts'

export interface SiteAppOptions {
  namespaces: SitePreviewNamespace[]
  lexicons?: readonly NamespaceLexicon[]
  loadNamespace?: (prefix: string) => Promise<PreviewNamespace>
  derived?: Readonly<Record<string, SiteDerivedGlyph>>
  sources?: Readonly<Record<string, SiteNamespaceSource>>
  localRecords?: readonly LocalNamespaceRecord[]
  storage?: LocalNamespacesStorage | null
  /** Content-hash versions keyed by icons/ asset path for cache busting. */
  assetVersions?: Readonly<Record<string, string>>
}

export interface SiteAppHandle {
  data: SiteData
}

const SHELL_HTML = `
<div class="site-app">
  <a class="skip-link" href="#main-content">跳到主要内容</a>
  <header class="site-header">
    <a class="brand" href="#/" aria-label="iconsome site 首页">
      <span class="brand-mark" aria-hidden="true">◈</span>
      <span class="brand-name">iconsome <strong>site</strong></span>
    </a>
    <nav class="site-nav" aria-label="主导航">
      <a href="#/" data-role="nav-home">命名空间</a>
      <a href="#/icons" data-role="nav-collection">全部图标</a>
      <a href="#/manage" data-role="nav-manage">管理</a>
      <a href="compose/" data-role="nav-compose">造字工作台</a>
    </nav>
    <span class="site-tagline">Iconify 命名空间预览</span>
    <span class="app-switcher-slot" data-role="app-switcher"></span>
    <button type="button" class="ghost-button theme-toggle" data-action="cycle-theme" aria-label="切换主题">主题：跟随系统</button>
  </header>
  <main id="main-content" class="site-main" data-role="view" tabindex="-1"></main>
  <footer class="site-footer">
    <span>iconsome · 命名空间预览与文档</span>
  </footer>
  <dialog class="icon-dialog" data-role="icon-dialog" aria-labelledby="icon-dialog-title">
    <div class="dialog-head">
      <div class="dialog-title">
        <span class="badge prefix" data-role="dialog-prefix"></span>
        <h2 id="icon-dialog-title" data-role="dialog-name"></h2>
      </div>
      <button type="button" class="ghost-button" data-action="close-dialog">关闭</button>
    </div>
    <div class="dialog-body">
      <div class="dialog-preview-column">
        <div class="preview-size-controls" data-role="preview-size-controls" role="group" aria-label="预览尺寸">
          <span class="preview-size-label">预览</span>
          ${SITE_PREVIEW_SIZES.map(size => `<button type="button" class="preview-size-button" data-preview-size="${size}" aria-pressed="false">${size}</button>`).join('')}
        </div>
        <div class="dialog-preview" data-role="dialog-preview"></div>
      </div>
      <div class="dialog-info">
        <p class="dialog-reference">
          <code data-role="dialog-reference"></code>
          <button type="button" class="mini-button primary" data-action="copy-reference">复制引用</button>
          <button type="button" class="mini-button" data-action="copy-expression">复制表达式</button>
        </p>
        <div class="dialog-actions dialog-editor-actions">
          <a class="mini-button" data-role="edit-draw" href="/draw/">在 Draw 中编辑</a>
          <a class="mini-button" data-role="use-compose" href="/compose/">在 Compose 中使用</a>
        </div>
        <p class="dialog-meta" data-role="dialog-meta"></p>
        <p class="dialog-alias" data-role="dialog-alias" hidden></p>
        <div class="dialog-semantics" data-role="dialog-semantics" hidden></div>
        <div class="dialog-related" data-role="dialog-related" hidden>
          <span class="dialog-related-label">相关图标</span>
          <div class="dialog-related-list" data-role="dialog-related-list"></div>
        </div>
        <pre class="dialog-code dialog-expression" data-role="dialog-expression" hidden></pre>
        <div class="dialog-actions">
          <button type="button" class="mini-button" data-action="copy-link">复制链接</button>
          <button type="button" class="mini-button" data-action="copy-expression-link">复制表达式链接</button>
          <button type="button" class="mini-button" data-action="copy-iconify">复制 Iconify 用法</button>
          <button type="button" class="mini-button" data-action="copy-svg-link">复制 SVG 链接</button>
          <button type="button" class="mini-button" data-action="copy-html">复制 HTML</button>
          <button type="button" class="mini-button" data-action="copy-json">复制 JSON</button>
          <a class="mini-button" data-role="download-svg" download>下载 SVG</a>
          <a class="mini-button" data-role="download-json" download>下载命名空间 JSON</a>
          <button type="button" class="mini-button" data-action="copy-svg">复制 SVG 源码</button>
          <button type="button" class="mini-button" data-action="copy-body">复制 body</button>
        </div>
        <pre class="dialog-code"><code data-role="dialog-svg"></code></pre>
      </div>
    </div>
  </dialog>
  <dialog class="ui-dialog confirm-dialog" data-role="confirm-dialog" aria-labelledby="confirm-dialog-title">
    <h2 id="confirm-dialog-title" class="ui-dialog__title" data-role="confirm-title"></h2>
    <p class="confirm-message" data-role="confirm-message"></p>
    <div class="ui-dialog__actions">
      <button type="button" class="ui-button" data-action="confirm-cancel">取消</button>
      <button type="button" class="ui-button ui-button--danger" data-role="confirm-ok" data-action="confirm-ok">确认</button>
    </div>
  </dialog>
  <div class="site-tooltip" data-role="site-tooltip" role="tooltip" aria-hidden="true"></div>
  <div class="toast" data-role="toast" role="status" hidden></div>
</div>
`

export function mountSiteApp(root: HTMLElement, options: SiteAppOptions): SiteAppHandle {
  root.innerHTML = SHELL_HTML

  const previews: SitePreviewNamespace[] = [...options.namespaces]
  let localRecords: LocalNamespaceRecord[] = [
    ...(options.localRecords ?? []),
  ]
  function buildCurrentData(): SiteData {
    const localPreviews = previewsFromLocalRecords(localRecords)
    return buildSiteData(
      [
        ...previews,
        ...localPreviews,
      ],
      options.lexicons ?? [],
      options.derived ?? {},
      {
        sources: {
          ...(options.sources ?? {}),
          ...sourcesForPrefixes(localRecords.map(record => record.prefix)),
        },
      },
    )
  }
  let data = buildCurrentData()
  function versionedAssetUrl(path: string): string {
    const version = options.assetVersions?.[path]
    return resolveSiteAssetUrl(window.location.href, buildVersionedAssetPath(path, version))
  }
  const loadedNamespaces = new Set(previews.filter(preview => preview.partial !== true).map(preview => preview.prefix))
  const pendingLoads = new Map<string, Promise<void>>()
  let loadGeneration = 0
  let loadingKey: string | null = null
  const siteApp = queryElement<HTMLElement>(root, '.site-app')
  const view = queryElement<HTMLElement>(root, '[data-role="view"]')
  const siteTooltip = queryElement<HTMLElement>(root, '[data-role="site-tooltip"]')
  const navManage = queryElement<HTMLAnchorElement>(root, '[data-role="nav-manage"]')
  const navHome = queryElement<HTMLAnchorElement>(root, '[data-role="nav-home"]')
  const navCollection = queryElement<HTMLAnchorElement>(root, '[data-role="nav-collection"]')
  const dialog = queryElement<HTMLDialogElement>(root, '[data-role="icon-dialog"]')
  const dialogPrefix = queryElement<HTMLElement>(root, '[data-role="dialog-prefix"]')
  const dialogName = queryElement<HTMLElement>(root, '[data-role="dialog-name"]')
  const dialogPreview = queryElement<HTMLElement>(root, '[data-role="dialog-preview"]')
  const previewSizeControls = queryElement<HTMLElement>(root, '[data-role="preview-size-controls"]')
  const dialogReference = queryElement<HTMLElement>(root, '[data-role="dialog-reference"]')
  const dialogMeta = queryElement<HTMLElement>(root, '[data-role="dialog-meta"]')
  const dialogAlias = queryElement<HTMLElement>(root, '[data-role="dialog-alias"]')
  const dialogSemantics = queryElement<HTMLElement>(root, '[data-role="dialog-semantics"]')
  const dialogRelated = queryElement<HTMLElement>(root, '[data-role="dialog-related"]')
  const dialogRelatedList = queryElement<HTMLElement>(root, '[data-role="dialog-related-list"]')
  const dialogExpression = queryElement<HTMLElement>(root, '[data-role="dialog-expression"]')
  const dialogSvg = queryElement<HTMLElement>(root, '[data-role="dialog-svg"]')
  const downloadSvgLink = queryElement<HTMLAnchorElement>(root, '[data-role="download-svg"]')
  const downloadJsonLink = queryElement<HTMLAnchorElement>(root, '[data-role="download-json"]')
  const editDrawLink = queryElement<HTMLAnchorElement>(root, '[data-role="edit-draw"]')
  const useComposeLink = queryElement<HTMLAnchorElement>(root, '[data-role="use-compose"]')
  const toast = queryElement<HTMLElement>(root, '[data-role="toast"]')
  const confirmDialog = queryElement<HTMLDialogElement>(root, '[data-role="confirm-dialog"]')
  const confirmTitle = queryElement<HTMLElement>(root, '[data-role="confirm-title"]')
  const confirmMessage = queryElement<HTMLElement>(root, '[data-role="confirm-message"]')
  const confirmOkButton = queryElement<HTMLButtonElement>(root, '[data-role="confirm-ok"]')
  const themeToggle = queryElement<HTMLButtonElement>(root, '[data-action="cycle-theme"]')
  const appSwitcher = queryElement<HTMLElement>(root, '[data-role="app-switcher"]')
  mountWorkbenchNav(appSwitcher, 'site', document)
  const prefersDarkQuery = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null
  let themePreference = loadSiteThemePreference(readThemeStorage())
  let previewSize = loadSitePreviewSize(readThemeStorage())

  let route: SiteRoute = { view: 'home' }
  let renderedViewKey: string | null = null
  let homeQuery = ''
  let homeCategory = ''
  let homeTag = ''
  let homePalette: SitePaletteFilter = ''
  let homeLicense = ''
  let homeSort: SiteNamespaceSort = 'name'
  let collectionQuery = ''
  let collectionCategory = ''
  let collectionVariant = ''
  let collectionTag = ''
  let collectionPalette: SitePaletteFilter = ''
  let collectionLicense = ''
  let collectionKind: SiteIconKind = 'all'
  let namespaceQuery = ''
  let namespaceKind: SiteIconKind = 'all'
  let namespaceCategory = ''
  let namespaceVariant = ''
  let namespaceGraph = false
  let graphHandle: GraphViewHandle | null = null
  let graphLoadGeneration = 0
  let graphSearchTimer: number | undefined
  let currentIcon: SiteIcon | null = null
  let toastTimer: number | undefined
  let confirmCallback: (() => void) | null = null
  const relationEngineCache = new Map<string, Promise<RelationEngine | null>>()
  const collectionIndexes = new Map<string, CollectionIndex>()
  const collectionMetadataLoaded = new Set<string>()
  const collectionMetadataPending = new Map<string, Promise<void>>()
  let relatedHoverTimer: number | undefined
  let relatedHoverReference: string | null = null
  let relatedGeneration = 0
  let dialogRelatedGeneration = 0

  function readThemeStorage(): Storage | null {
    try {
      return window.localStorage
    }
    catch {
      return null
    }
  }

  function applyTheme(): void {
    const resolved = resolveSiteTheme(themePreference, prefersDarkQuery?.matches ?? false)
    applySiteThemeToDocument(document.documentElement, resolved)
    const label = siteThemeLabel(themePreference)
    themeToggle.textContent = label
    themeToggle.setAttribute('aria-label', `${label}，点击切换主题`)
    themeToggle.setAttribute('aria-pressed', String(themePreference !== 'system'))
    themeToggle.title = '切换主题（跟随系统 / 浅色 / 深色）'
  }

  function showToast(message: string): void {
    toast.textContent = message
    toast.hidden = false
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => {
      toast.hidden = true
    }, 2200)
  }

  let tooltipAnchor: Element | null = null

  function hideSiteTooltip(): void {
    tooltipAnchor = null
    siteTooltip.classList.remove('is-visible')
    siteTooltip.setAttribute('aria-hidden', 'true')
  }

  function positionSiteTooltip(anchor: Element): void {
    const rect = anchor.getBoundingClientRect()
    const tipRect = siteTooltip.getBoundingClientRect()
    const margin = 8
    const gap = 6
    let top = rect.bottom + gap
    if (top + tipRect.height > window.innerHeight - margin)
      top = Math.max(margin, rect.top - gap - tipRect.height)
    const centered = rect.left + rect.width / 2 - tipRect.width / 2
    const left = Math.max(margin, Math.min(window.innerWidth - tipRect.width - margin, centered))
    siteTooltip.style.left = `${Math.round(left)}px`
    siteTooltip.style.top = `${Math.round(top)}px`
  }

  function showSiteTooltip(anchor: Element, text: string): void {
    if (text === '') {
      hideSiteTooltip()
      return
    }
    tooltipAnchor = anchor
    siteTooltip.textContent = text
    siteTooltip.setAttribute('aria-hidden', 'false')
    siteTooltip.classList.add('is-visible')
    positionSiteTooltip(anchor)
  }

  function tooltipAnchorFromEvent(event: Event): HTMLElement | null {
    return (event.target as Element | null)?.closest<HTMLElement>('[data-tooltip]') ?? null
  }

  function handleTooltipPointerOver(event: Event): void {
    if ((event as PointerEvent).pointerType === 'touch')
      return
    const anchor = tooltipAnchorFromEvent(event)
    if (!anchor)
      return
    const related = (event as PointerEvent).relatedTarget as Node | null
    if (related && anchor.contains(related))
      return
    showSiteTooltip(anchor, anchor.getAttribute('data-tooltip') ?? '')
  }

  function handleTooltipPointerOut(event: Event): void {
    if ((event as PointerEvent).pointerType === 'touch')
      return
    const anchor = tooltipAnchorFromEvent(event)
    if (!anchor)
      return
    const related = (event as PointerEvent).relatedTarget as Node | null
    if (related && anchor.contains(related))
      return
    if (tooltipAnchor === anchor)
      hideSiteTooltip()
  }

  function handleTooltipFocusIn(event: Event): void {
    const anchor = tooltipAnchorFromEvent(event)
    if (anchor)
      showSiteTooltip(anchor, anchor.getAttribute('data-tooltip') ?? '')
  }

  function handleTooltipFocusOut(event: Event): void {
    const anchor = tooltipAnchorFromEvent(event)
    if (!anchor)
      return
    const related = (event as FocusEvent).relatedTarget as Node | null
    if (related && anchor.contains(related))
      return
    if (tooltipAnchor === anchor)
      hideSiteTooltip()
  }

  function openConfirm(options: { title: string, message: string, confirmLabel: string, danger?: boolean, onConfirm: () => void }): void {
    confirmTitle.textContent = options.title
    confirmMessage.textContent = options.message
    confirmOkButton.textContent = options.confirmLabel
    confirmOkButton.classList.toggle('ui-button--danger', options.danger === true)
    confirmOkButton.classList.toggle('ui-button--primary', options.danger !== true)
    confirmCallback = options.onConfirm
    if (typeof confirmDialog.showModal === 'function') {
      if (!confirmDialog.open)
        confirmDialog.showModal()
      confirmDialog.querySelector<HTMLElement>('[data-action="confirm-cancel"]')?.focus()
    }
    else {
      confirmDialog.setAttribute('open', '')
    }
  }

  function closeConfirm(confirmed: boolean): void {
    const callback = confirmCallback
    confirmCallback = null
    if (typeof confirmDialog.close === 'function') {
      if (confirmDialog.open)
        confirmDialog.close()
    }
    else if (confirmDialog.hasAttribute('open')) {
      confirmDialog.removeAttribute('open')
    }
    if (confirmed && callback)
      callback()
  }

  function setFieldError(form: HTMLFormElement, name: string, message: string | null): void {
    const field = form.querySelector<HTMLElement>(`[name="${name}"]`)
    if (field)
      field.setAttribute('aria-invalid', message ? 'true' : 'false')
    const wrapper = field?.closest('.filter-field')
    if (!wrapper)
      return
    let error = wrapper.querySelector<HTMLElement>('.ui-field__error')
    if (!message) {
      error?.remove()
      return
    }
    if (!error) {
      error = document.createElement('span')
      error.className = 'ui-field__error'
      wrapper.append(error)
    }
    error.textContent = message
  }

  function clearFormErrors(form: HTMLFormElement): void {
    for (const field of form.querySelectorAll<HTMLElement>('[aria-invalid]'))
      field.setAttribute('aria-invalid', 'false')
    for (const error of form.querySelectorAll<HTMLElement>('.ui-field__error'))
      error.remove()
  }

  async function copyText(text: string, message: string): Promise<void> {
    try {
      await writeClipboard(text)
      showToast(message)
    }
    catch (error) {
      showToast(`复制失败：${error instanceof Error
        ? error.message
        : String(error)}`)
    }
  }

  function updateNavState(): void {
    const setCurrent = (link: HTMLAnchorElement, current: boolean): void => {
      if (current)
        link.setAttribute('aria-current', 'page')
      else
        link.removeAttribute('aria-current')
    }
    setCurrent(navHome, route.view === 'home')
    setCurrent(navCollection, route.view === 'collection')
    setCurrent(navManage, route.view === 'manage' || route.view === 'manage-namespace')
  }

  function querySignature(query: SiteRouteQuery | undefined): string {
    if (!query)
      return ''
    return JSON.stringify([
      query.s ?? '',
      query.view ?? '',
      query.kind ?? '',
      query.category ?? '',
      query.variant ?? '',
      query.tag ?? '',
      query.palette ?? '',
      query.license ?? '',
      query.sort ?? '',
    ])
  }

  function viewKey(next: SiteRoute): string {
    if (next.view === 'home')
      return `home:${querySignature(next.query)}`
    if (next.view === 'collection')
      return `collection:${querySignature(next.query)}`
    if (next.view === 'manage')
      return 'manage'
    if (next.view === 'manage-namespace')
      return `manage:${next.prefix}`
    const iconKey = next.query?.view === 'graph'
      ? `:${next.icon ?? ''}`
      : ''
    return `namespace:${next.prefix}${iconKey}:${querySignature(next.query)}`
  }

  function applyRouteQuery(next: SiteRoute): void {
    const query = 'query' in next
      ? next.query ?? {}
      : {}
    if (next.view === 'home') {
      homeQuery = query.s ?? ''
      homeCategory = query.category ?? ''
      homeTag = query.tag ?? ''
      homePalette = (query.palette ?? '') as SitePaletteFilter
      homeLicense = query.license ?? ''
      homeSort = (query.sort ?? 'name') as SiteNamespaceSort
    }
    else if (next.view === 'collection') {
      collectionQuery = query.s ?? ''
      collectionCategory = query.category ?? ''
      collectionVariant = query.variant ?? ''
      collectionTag = query.tag ?? ''
      collectionPalette = (query.palette ?? '') as SitePaletteFilter
      collectionLicense = query.license ?? ''
      collectionKind = query.kind ?? 'all'
    }
    else if (next.view === 'namespace') {
      namespaceQuery = query.s ?? ''
      namespaceKind = query.kind ?? 'all'
      namespaceCategory = query.category ?? ''
      namespaceVariant = query.variant ?? ''
      namespaceGraph = query.view === 'graph'
    }
    else {
      namespaceGraph = false
    }
  }

  function currentQuery(): SiteRouteQuery {
    const query: SiteRouteQuery = {}
    if (route.view === 'manage' || route.view === 'manage-namespace')
      return query
    if (route.view === 'home') {
      if (homeQuery.trim() !== '')
        query.s = homeQuery
      if (homeCategory)
        query.category = homeCategory
      if (homeTag)
        query.tag = homeTag
      if (homePalette)
        query.palette = homePalette
      if (homeLicense)
        query.license = homeLicense
      if (homeSort !== 'name')
        query.sort = homeSort
    }
    else if (route.view === 'collection') {
      if (collectionQuery.trim() !== '')
        query.s = collectionQuery
      if (collectionKind !== 'all')
        query.kind = collectionKind
      if (collectionCategory)
        query.category = collectionCategory
      if (collectionVariant)
        query.variant = collectionVariant
      if (collectionTag)
        query.tag = collectionTag
      if (collectionPalette)
        query.palette = collectionPalette
      if (collectionLicense)
        query.license = collectionLicense
    }
    else {
      if (namespaceQuery.trim() !== '')
        query.s = namespaceQuery
      if (namespaceKind !== 'all')
        query.kind = namespaceKind
      if (namespaceCategory)
        query.category = namespaceCategory
      if (namespaceVariant)
        query.variant = namespaceVariant
      if (namespaceGraph)
        query.view = 'graph'
    }
    return query
  }

  function routeWithQuery(query: SiteRouteQuery): SiteRoute {
    const hasQuery = Object.keys(query).length > 0
    if (route.view === 'manage' || route.view === 'manage-namespace')
      return route
    if (route.view === 'home') {
      return hasQuery
        ? { view: 'home', query }
        : { view: 'home' }
    }
    if (route.view === 'collection') {
      return hasQuery
        ? { view: 'collection', query }
        : { view: 'collection' }
    }
    const base: SiteRoute = route.icon === undefined
      ? { view: 'namespace', prefix: route.prefix }
      : { view: 'namespace', prefix: route.prefix, icon: route.icon }
    if (hasQuery)
      base.query = query
    return base
  }

  function syncRouteQuery(): void {
    const target = routeWithQuery(currentQuery())
    const hash = buildSiteHash(target)
    if (window.location.hash !== hash)
      window.history.replaceState(null, '', hash)
  }

  function namespaceRouteQuery(): SiteRouteQuery {
    const query: SiteRouteQuery = {}
    if (namespaceQuery.trim() !== '')
      query.s = namespaceQuery
    if (namespaceKind !== 'all')
      query.kind = namespaceKind
    if (namespaceCategory)
      query.category = namespaceCategory
    if (namespaceVariant)
      query.variant = namespaceVariant
    if (namespaceGraph)
      query.view = 'graph'
    return query
  }

  function localRecord(prefix: string): LocalNamespaceRecord | undefined {
    return localRecords.find(record => record.prefix === prefix)
  }

  function builtinPrefixes(): string[] {
    return previews.map(preview => preview.prefix)
  }

  function commitLocalRecords(next: LocalNamespaceRecord[], message: string): boolean {
    const saved = saveLocalNamespaces(options.storage ?? null, next)
    if (!saved.ok) {
      showToast(saved.error ?? '本地存储写入失败')
      return false
    }
    localRecords = next
    data = buildCurrentData()
    renderedViewKey = null
    showToast(message)
    renderRoute()
    return true
  }

  function manageError(action: string, error: unknown): void {
    if (error instanceof NamespaceOperationError) {
      showToast(`${action}失败：${error.message}`)
    }
    else {
      showToast(`${action}失败：${error instanceof Error
        ? error.message
        : String(error)}`)
    }
  }

  function manifestFromPreview(namespace: SiteNamespace, targetPrefix: string, nameOverride?: string): IconifyJSON {
    const info: Record<string, unknown> = { ...namespace.info }
    delete info.total
    if (typeof info.name !== 'string' || info.name.trim() === '')
      info.name = namespace.name
    if (nameOverride && nameOverride.trim() !== '')
      info.name = nameOverride.trim()
    const icons: Record<string, IconifyIcon> = {}
    for (const icon of namespace.icons) {
      const entry: IconifyIcon = { body: icon.body }
      if (icon.width !== namespace.width)
        entry.width = icon.width
      if (icon.height !== namespace.height)
        entry.height = icon.height
      if (icon.hidden)
        entry.hidden = true
      icons[icon.name] = entry
    }
    const aliases: Record<string, IconifyAlias> = {}
    for (const alias of namespace.aliases)
      aliases[alias.name] = { parent: alias.canonicalName }
    return {
      prefix: targetPrefix,
      info: info as unknown as IconifyInfo,
      width: namespace.width,
      height: namespace.height,
      icons,
      ...(Object.keys(aliases).length > 0
        ? { aliases }
        : {}),
    }
  }

  function readFileText(file: File): Promise<string> {
    if (typeof file.text === 'function')
      return file.text()
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(reader.error ?? new Error('读取文件失败'))
      reader.readAsText(file)
    })
  }

  function formText(form: HTMLFormElement, name: string): string {
    const field = form.elements.namedItem(name)
    if (field && 'value' in field)
      return String((field as { value: unknown }).value ?? '')
    return ''
  }

  function formChecked(form: HTMLFormElement, name: string): boolean {
    const field = form.elements.namedItem(name)
    return Boolean(field && 'checked' in field && (field as { checked: boolean }).checked)
  }

  function formFiles(form: HTMLFormElement, name: string): File[] {
    const field = form.elements.namedItem(name)
    if (!field || !('files' in field))
      return []
    return Array.from((field as HTMLInputElement).files ?? [])
  }

  function optionalMetaValue(value: string): string | null {
    const trimmed = value.trim()
    return trimmed === ''
      ? null
      : trimmed
  }

  function buildIconHash(icon: SiteIcon): string {
    const query = route.view === 'namespace' && route.prefix === icon.namespace
      ? namespaceRouteQuery()
      : {}
    return buildSiteHash({
      view: 'namespace',
      prefix: icon.namespace,
      icon: icon.name,
      ...(Object.keys(query).length > 0
        ? { query }
        : {}),
    })
  }

  function missingNamespacesForRoute(next: SiteRoute): string[] {
    const needAll = next.view === 'collection' || (next.view === 'home' && homeFiltersActive())
    if (needAll)
      return previews.filter(preview => preview.partial === true && !loadedNamespaces.has(preview.prefix)).map(preview => preview.prefix)
    if (next.view === 'namespace' || next.view === 'manage-namespace') {
      const preview = previews.find(item => item.prefix === next.prefix)
      if (preview?.partial === true && !loadedNamespaces.has(preview.prefix))
        return [next.prefix]
    }
    return []
  }

  function loadNamespacePrefix(prefix: string): Promise<void> {
    if (loadedNamespaces.has(prefix) || !options.loadNamespace)
      return Promise.resolve()
    const existing = pendingLoads.get(prefix)
    if (existing)
      return existing
    const task = options.loadNamespace(prefix).then((loaded) => {
      const index = previews.findIndex(preview => preview.prefix === prefix)
      const existing = index >= 0
        ? previews[index]
        : undefined
      const next: SitePreviewNamespace = {
        ...loaded,
        partial: false,
        ...(existing?.hasCollectionMetadata === true
          ? { hasCollectionMetadata: true }
          : {}),
      }
      if (index >= 0)
        previews[index] = next
      else
        previews.push(next)
      loadedNamespaces.add(prefix)
      data = buildCurrentData()
    }).finally(() => {
      pendingLoads.delete(prefix)
    })
    pendingLoads.set(prefix, task)
    return task
  }

  function renderLoading(next: SiteRoute): void {
    const label = next.view === 'namespace' || next.view === 'manage-namespace'
      ? `正在加载 ${next.prefix} 图标库…`
      : '正在加载全部图标…'
    view.innerHTML = `<section class="empty-panel"><div class="ui-empty" role="status" aria-live="polite"><strong>${escapeHtml(label)}</strong><span>首次加载后会在本次会话内缓存，请稍候。</span></div></section>`
  }

  function renderLoadError(error: unknown): void {
    renderedViewKey = null
    loadingKey = null
    const message = error instanceof Error
      ? error.message
      : String(error)
    view.innerHTML = `<section class="empty-panel"><div class="ui-empty" role="alert"><strong>图标库加载失败</strong><span>${escapeHtml(message)}</span><button type="button" class="ui-button" data-action="retry-load">重试</button></div></section>`
  }

  function ensureCurrentRouteDataLoaded(): boolean {
    const missing = missingNamespacesForRoute(route)
    if (missing.length === 0)
      return true
    const generation = loadGeneration
    const container = view.querySelector<HTMLElement>('[data-role="home-content"], [data-role="collection-results"], [data-role="namespace-results"]')
    if (container)
      container.innerHTML = '<div class="ui-empty" role="status" aria-live="polite"><strong>正在加载全部图标…</strong><span>首次加载后会在本次会话内缓存，请稍候。</span></div>'
    void Promise.all(missing.map(prefix => loadNamespacePrefix(prefix))).then(() => {
      if (generation !== loadGeneration)
        return
      loadingKey = null
      renderedViewKey = null
      renderRoute()
    }).catch((error: unknown) => {
      if (generation === loadGeneration)
        renderLoadError(error)
    })
    return false
  }

  function destroyGraphView(): void {
    graphLoadGeneration++
    window.clearTimeout(graphSearchTimer)
    graphSearchTimer = undefined
    if (graphHandle) {
      graphHandle.destroy()
      graphHandle = null
    }
  }

  function graphSearchMatchesFor(namespace: SiteNamespace): Set<string> {
    if (namespaceQuery.trim() === '')
      return new Set()
    const results = searchSiteIcons(data, namespaceQuery, { namespace: namespace.prefix })
    return new Set(results.map(icon => icon.canonicalName))
  }

  function graphRootFor(namespace: SiteNamespace): string | null {
    if (route.view === 'namespace' && route.icon) {
      const icon = findSiteIcon(data, `${namespace.prefix}:${route.icon}`)
      if (icon)
        return icon.canonicalName
    }
    if (namespaceQuery.trim() !== '') {
      const results = searchSiteIcons(data, namespaceQuery, { namespace: namespace.prefix })
      const first = results.find(icon => !icon.isAlias) ?? results[0]
      if (first)
        return first.canonicalName
    }
    const visible = namespace.icons.find(icon => !icon.hidden) ?? namespace.icons[0]
    return visible?.name ?? null
  }

  function updateGraphFocusHash(prefix: string, name: string): void {
    const query: SiteRouteQuery = { view: 'graph' }
    if (namespaceQuery.trim() !== '')
      query.s = namespaceQuery
    if (namespaceCategory)
      query.category = namespaceCategory
    if (namespaceVariant)
      query.variant = namespaceVariant
    const hash = buildSiteHash({
      view: 'namespace',
      prefix,
      icon: name,
      query,
    })
    if (window.location.hash !== hash)
      window.history.replaceState(null, '', hash)
    document.title = `${name} · 图谱 · iconsome site`
  }

  function renderGraphRoute(namespace: SiteNamespace): void {
    const generation = ++graphLoadGeneration
    graphHandle?.destroy()
    graphHandle = null
    view.innerHTML = `<nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
      <section class="namespace-header graph-header">
        <div class="namespace-title">
          <h1>${escapeHtml(namespace.name)}</h1>
          <code class="prefix-chip">${escapeHtml(namespace.prefix)}</code>
          <span class="badge alias">图谱</span>
          <button type="button" class="mini-button" data-action="close-graph">返回图标网格</button>
          <a class="mini-button namespace-compose-link" href="${resolveSiteAssetUrl(window.location.href, buildComposeEditorPath({ namespace: namespace.prefix }))}">在 Compose 中打开</a>
        </div>
        <div class="search-box">
          <input type="search" class="ui-input" data-role="site-search" value="${escapeHtml(namespaceQuery)}" placeholder="搜索图标以聚焦图谱（名称 / 别名 / 标签）" aria-label="在图谱中搜索图标" autocomplete="off" />
        </div>
      </section>
      <div class="graph-shell" data-role="graph-shell"><div class="ui-empty" role="status" aria-live="polite"><strong>正在加载关系图谱…</strong><span>首次加载会获取关系索引并计算邻域。</span></div></div>`
    const shell = queryElement<HTMLElement>(view, '[data-role="graph-shell"]')
    void loadRelationEngine(namespace.prefix).then(async (engine) => {
      if (generation !== graphLoadGeneration)
        return
      if (!engine) {
        shell.innerHTML = '<div class="ui-empty" role="alert"><strong>关系图谱加载失败</strong><span>当前命名空间暂无可用的关系索引。</span></div>'
        return
      }
      const rootName = graphRootFor(namespace)
      if (!rootName) {
        shell.innerHTML = '<div class="ui-empty" role="status"><strong>没有可展示的图标</strong><span>请尝试调整搜索或筛选条件。</span></div>'
        return
      }
      const iconMap = new Map(namespace.icons.map(icon => [icon.name, icon]))
      const module = await import('./graph.ts')
      if (generation !== graphLoadGeneration)
        return
      graphHandle = module.mountGraphView(shell, {
        prefix: namespace.prefix,
        namespaceName: namespace.name,
        iconsByName: iconMap,
        engine,
        rootName,
        searchQuery: namespaceQuery,
        searchMatches: graphSearchMatchesFor(namespace),
        onOpenIcon: (icon) => {
          window.location.hash = buildSiteHash({
            view: 'namespace',
            prefix: icon.namespace,
            icon: icon.name,
          })
        },
        onFocusChange: name => updateGraphFocusHash(namespace.prefix, name),
      })
    }).catch(() => {
      if (generation === graphLoadGeneration)
        shell.innerHTML = '<div class="ui-empty" role="alert"><strong>关系图谱加载失败</strong><span>请稍后重试。</span></div>'
    })
  }

  function loadCollectionMetadata(prefix: string): Promise<void> {
    if (collectionMetadataLoaded.has(prefix))
      return Promise.resolve()
    const pending = collectionMetadataPending.get(prefix)
    if (pending)
      return pending
    const task = fetch(versionedAssetUrl(buildCollectionAssetPath(prefix)), {
      headers: { Accept: 'application/json' },
    }).then(async (response) => {
      if (!response.ok)
        return null
      const data = await response.json() as unknown
      return parseCollectionMetadata(data, prefix)
    }).catch(() => null).then((metadata) => {
      collectionIndexes.set(prefix, buildCollectionIndex(metadata))
      collectionMetadataLoaded.add(prefix)
    }).finally(() => {
      collectionMetadataPending.delete(prefix)
    })
    collectionMetadataPending.set(prefix, task)
    return task
  }

  function splitCollectionFilter(value: string): string[] {
    return [
      ...new Set(value.split(',').map(item => item.trim()).filter(Boolean)),
    ]
  }

  function collectionFilterState(scope: 'collection' | 'namespace'): {
    categories: string[]
    variants: string[]
    set: (field: 'category' | 'variant', values: string[]) => void
  } {
    if (scope === 'namespace') {
      return {
        categories: splitCollectionFilter(namespaceCategory),
        variants: splitCollectionFilter(namespaceVariant),
        set: (field, values) => {
          const joined = [
            ...new Set(values),
          ].join(',')
          if (field === 'category')
            namespaceCategory = joined
          else
            namespaceVariant = joined
        },
      }
    }
    return {
      categories: splitCollectionFilter(collectionCategory),
      variants: splitCollectionFilter(collectionVariant),
      set: (field, values) => {
        const joined = [
          ...new Set(values),
        ].join(',')
        if (field === 'category')
          collectionCategory = joined
        else
          collectionVariant = joined
      },
    }
  }

  function toggleCollectionFilterValue(scope: 'category' | 'variant', value: string, stateScope: 'collection' | 'namespace' = 'collection'): void {
    const state = collectionFilterState(stateScope)
    if (value === '') {
      state.set(scope, [])
      return
    }
    const current = scope === 'category'
      ? state.categories
      : state.variants
    const next = current.includes(value)
      ? current.filter(item => item !== value)
      : [...current, value]
    state.set(scope, next)
  }

  function collectionTaxonomy(prefix?: string): {
    categories: Array<{ name: string, count: number }>
    variants: Array<{ name: string, count: number }>
  } {
    const categoryCounts = new Map<string, number>()
    const variantCounts = new Map<string, number>()
    const variantOrder: string[] = []
    for (const namespace of data.namespaces) {
      if (prefix && namespace.prefix !== prefix)
        continue
      const index = collectionIndexes.get(namespace.prefix)
      if (!index)
        continue
      for (const [name, list] of Object.entries(index.categories))
        categoryCounts.set(name, (categoryCounts.get(name) ?? 0) + list.length)
      for (const name of index.variantNames) {
        if (!variantOrder.includes(name))
          variantOrder.push(name)
      }
      for (const icon of namespace.icons) {
        if (icon.hidden)
          continue
        const variant = resolveCollectionVariant(icon.name, index.variants)
        if (variant)
          variantCounts.set(variant, (variantCounts.get(variant) ?? 0) + 1)
      }
    }
    return {
      categories: [
        ...categoryCounts.entries(),
      ]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, count]) => ({ name, count })),
      variants: variantOrder.map(name => ({ name, count: variantCounts.get(name) ?? 0 })),
    }
  }

  function collectionIconTaxonomy(icon: SiteIcon): { categories: string[], variant: string | null } {
    const index = collectionIndexes.get(icon.namespace)
    if (!index)
      return { categories: [], variant: null }
    return {
      categories: index.categoryByIcon.get(icon.canonicalName) ?? [],
      variant: resolveCollectionVariant(icon.canonicalName, index.variants),
    }
  }

  function namespaceUsesCollectionUI(namespace: SiteNamespace): boolean {
    const index = collectionIndexes.get(namespace.prefix)
    if (!index)
      return false
    return Object.keys(index.categories).length > 0 || index.variants.length > 0
  }

  function graphNamespaceForCollection(): SiteNamespace | undefined {
    return data.namespaces.find(namespace => namespace.source !== 'local' && namespace.prefix === 'carbon')
      ?? data.namespaces.find(namespace => namespace.source !== 'local')
      ?? data.namespaces[0]
  }

  function renderRoute(): void {
    const generation = ++loadGeneration
    const next = parseSiteHash(window.location.hash)
    const nextKey = viewKey(next)
    const sameView = nextKey === renderedViewKey
    route = next
    applyRouteQuery(next)
    updateNavState()
    hideSiteTooltip()
    const graphRouteActive = route.view === 'namespace' && namespaceGraph
    siteApp.classList.toggle('is-graph-route', graphRouteActive)
    view.classList.toggle('is-graph-route', graphRouteActive)
    if (graphHandle && (next.view !== 'namespace' || next.query?.view !== 'graph' || !sameView))
      destroyGraphView()
    const missing = missingNamespacesForRoute(next)
    if (missing.length > 0) {
      if (loadingKey === nextKey)
        return
      loadingKey = nextKey
      renderedViewKey = null
      closeDialogWithoutSync()
      renderLoading(next)
      document.title = '正在加载 · iconsome site'
      void Promise.all(missing.map(prefix => loadNamespacePrefix(prefix))).then(() => {
        if (generation !== loadGeneration)
          return
        loadingKey = null
        renderedViewKey = null
        renderRoute()
      }).catch((error: unknown) => {
        if (generation === loadGeneration)
          renderLoadError(error)
      })
      return
    }
    if (route.view === 'collection' && route.query?.view === 'graph') {
      const targetNamespace = graphNamespaceForCollection()
      if (targetNamespace) {
        const targetHash = buildSiteHash({
          view: 'namespace',
          prefix: targetNamespace.prefix,
          query: { view: 'graph' },
        })
        window.history.replaceState(null, '', targetHash)
        renderRoute()
        return
      }
    }
    let missingMetadata: string[] = []
    if (route.view === 'collection') {
      missingMetadata = data.namespaces
        .filter(namespace => namespace.source !== 'local' && namespace.hasCollectionMetadata === true && !collectionMetadataLoaded.has(namespace.prefix))
        .map(namespace => namespace.prefix)
    }
    else if (route.view === 'namespace' && route.query?.view !== 'graph') {
      const namespace = findNamespace(data, route.prefix)
      if (namespace && namespace.source !== 'local' && namespace.hasCollectionMetadata === true && !collectionMetadataLoaded.has(namespace.prefix))
        missingMetadata = [namespace.prefix]
    }
    if (missingMetadata.length > 0) {
      if (loadingKey === nextKey)
        return
      loadingKey = nextKey
      renderedViewKey = null
      closeDialogWithoutSync()
      renderLoading(next)
      document.title = '正在加载 · iconsome site'
      void Promise.all(missingMetadata.map(prefix => loadCollectionMetadata(prefix))).then(() => {
        if (generation !== loadGeneration)
          return
        loadingKey = null
        renderedViewKey = null
        renderRoute()
      }).catch((error: unknown) => {
        if (generation === loadGeneration)
          renderLoadError(error)
      })
      return
    }
    loadingKey = null
    clearRelatedHighlight()
    if (route.view === 'manage') {
      if (!sameView) {
        renderedViewKey = nextKey
        renderManageView()
      }
      document.title = '命名空间管理 · iconsome site'
      closeDialogWithoutSync()
    }
    else if (route.view === 'manage-namespace') {
      if (!sameView) {
        renderedViewKey = nextKey
        renderManageNamespaceView(route.prefix)
      }
      document.title = `管理 ${route.prefix} · iconsome site`
      closeDialogWithoutSync()
    }
    else if (route.view === 'collection') {
      if (!sameView) {
        renderedViewKey = nextKey
        renderCollectionView()
      }
      document.title = '全部图标 · iconsome site'
      closeDialogWithoutSync()
    }
    else if (route.view === 'namespace') {
      const namespace = findNamespace(data, route.prefix)
      if (namespace) {
        if (namespaceGraph) {
          if (!sameView) {
            renderedViewKey = nextKey
            renderGraphRoute(namespace)
          }
          document.title = `${namespace.name} (${namespace.prefix}) 图谱 · iconsome site`
          closeDialogWithoutSync()
        }
        else {
          if (!sameView) {
            renderedViewKey = nextKey
            if (namespaceUsesCollectionUI(namespace))
              renderNamespaceCollectionView(namespace)
            else
              renderNamespaceView(namespace)
          }
          document.title = `${namespace.name} (${namespace.prefix}) · iconsome site`
          if (route.icon) {
            const icon = findSiteIcon(data, `${namespace.prefix}:${route.icon}`)
            if (icon)
              openIconDialog(icon)
            else
              closeDialogWithoutSync()
          }
          else {
            closeDialogWithoutSync()
          }
        }
      }
      else {
        if (!sameView) {
          renderedViewKey = nextKey
          renderMissingNamespace(route.prefix)
        }
        document.title = '未找到命名空间 · iconsome site'
        closeDialogWithoutSync()
      }
    }
    else {
      if (!sameView) {
        renderedViewKey = 'home'
        renderHomeView()
      }
      document.title = 'iconsome site · 命名空间预览'
      closeDialogWithoutSync()
    }
  }

  function renderManageCard(namespace: SiteNamespace): string {
    const meta = describeNamespace(namespace).slice(0, 2).map(item => `${escapeHtml(item.label)}：${escapeHtml(item.value)}`).join(' · ')
    return `<a class="namespace-card manage-card" href="${buildSiteHash({ view: 'manage-namespace', prefix: namespace.prefix })}">
      <span class="card-head">
        <span class="prefix-chip">${escapeHtml(namespace.prefix)}</span>
        ${renderSourceBadge(namespace.source)}
        <span class="version-chip">${escapeHtml(namespace.version ?? '未声明版本')}</span>
      </span>
      <span class="card-title">${escapeHtml(namespace.name)}</span>
      <span class="card-meta">${escapeHtml(meta)}</span>
    </a>`
  }

  function renderManageView(): void {
    const localCards = localRecords
      .map(record => findNamespace(data, record.prefix))
      .filter((namespace): namespace is SiteNamespace => namespace !== undefined)
      .map(renderManageCard)
      .join('')
    const readonlyCards = data.namespaces
      .filter(namespace => !localRecords.some(record => record.prefix === namespace.prefix))
      .map(renderManageCard)
      .join('')
    view.innerHTML = `<nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
      <section class="hero">
        <h1>命名空间管理</h1>
        <p class="hero-lead">在浏览器本地创建、编辑、导入与导出命名空间；内置与派生集合保持只读，可复制为本地命名空间后编辑，或导出标准 Iconify JSON 后通过 CLI/PR 落库。</p>
      </section>
      <section class="manage-panel">
        <h2 class="section-title">本地命名空间</h2>
        ${localCards
          ? `<div class="namespace-grid">${localCards}</div>`
          : '<p class="empty-hint">还没有本地命名空间；可在下方新建或导入。</p>'}
      </section>
      <section class="manage-panel">
        <h2 class="section-title">只读命名空间</h2>
        <div class="namespace-grid">${readonlyCards}</div>
      </section>
      <section class="manage-panel">
        <h2 class="section-title">新建本地命名空间</h2>
        <form class="manage-form" data-action="create-namespace">
          <label class="filter-field"><span>prefix</span><input name="prefix" required pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" placeholder="例如 my-icons" autocomplete="off" /></label>
          <label class="filter-field"><span>名称</span><input name="name" placeholder="My Icons" autocomplete="off" /></label>
          <label class="filter-field"><span>作者</span><input name="author" autocomplete="off" /></label>
          <label class="filter-field"><span>许可</span><input name="license" placeholder="MIT" autocomplete="off" /></label>
          <label class="filter-field"><span>分类</span><input name="category" autocomplete="off" /></label>
          <label class="filter-field"><span>标签（逗号分隔）</span><input name="tags" autocomplete="off" /></label>
          <label class="filter-field"><span>palette</span><select name="palette"><option value="false">单色</option><option value="true">多色</option><option value="only">纯多色</option></select></label>
          <label class="filter-field"><span>默认宽度</span><input name="width" type="number" min="1" value="24" /></label>
          <label class="filter-field"><span>默认高度</span><input name="height" type="number" min="1" value="24" /></label>
          <button type="submit" class="mini-button primary">创建命名空间</button>
        </form>
      </section>
      <section class="manage-panel">
        <h2 class="section-title">导入</h2>
        <div class="manage-forms">
          <form class="manage-form" data-action="import-json">
            <label class="filter-field"><span>目标 prefix</span><input name="prefix" required placeholder="my-icons" autocomplete="off" /></label>
            <label class="filter-field"><span>Iconify JSON 文件</span><input name="file" type="file" accept=".json,application/json" required /></label>
            <button type="submit" class="mini-button">导入 JSON</button>
          </form>
          <form class="manage-form" data-action="import-svgs">
            <label class="filter-field"><span>目标 prefix</span><input name="prefix" required placeholder="my-icons" autocomplete="off" /></label>
            <label class="filter-field"><span>SVG 文件（可多选）</span><input name="files" type="file" accept=".svg,image/svg+xml" multiple required /></label>
            <button type="submit" class="mini-button">导入 SVG</button>
          </form>
        </div>
      </section>`
  }

  function authorObject(namespace: SiteNamespace): { name: string, url: string, email: string } {
    const raw = Array.isArray(namespace.info.author)
      ? namespace.info.author[0]
      : namespace.info.author
    return { name: raw?.name ?? '', url: raw?.url ?? '', email: raw?.email ?? '' }
  }

  function licenseObject(namespace: SiteNamespace): { title: string, spdx: string, url: string } {
    const raw = Array.isArray(namespace.info.license)
      ? namespace.info.license[0]
      : namespace.info.license
    return { title: raw?.title ?? '', spdx: raw?.spdx ?? '', url: raw?.url ?? '' }
  }

  function flagOptions(): string {
    return '<option value="">不修改</option><option value="true">是</option><option value="false">否</option>'
  }

  function renderManageNamespaceView(prefix: string): void {
    const namespace = findNamespace(data, prefix)
    if (!namespace) {
      view.innerHTML = `<nav class="breadcrumb"><a href="#/manage">← 命名空间管理</a></nav>
        <section class="empty-panel"><h1>未找到命名空间</h1><p>没有找到 prefix 为 <code>${escapeHtml(prefix)}</code> 的命名空间。</p><p><a class="mini-button" href="#/manage">返回管理列表</a></p></section>`
      return
    }
    const record = localRecord(prefix)
    const author = authorObject(namespace)
    const license = licenseObject(namespace)
    const meta = describeNamespace(namespace).map(item => `<div><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`).join('')
    if (!record) {
      view.innerHTML = `<nav class="breadcrumb"><a href="#/manage">← 命名空间管理</a></nav>
        <section class="namespace-header">
          <div class="namespace-title"><h1>${escapeHtml(namespace.name)}</h1><code class="prefix-chip">${escapeHtml(namespace.prefix)}</code>${renderSourceBadge(namespace.source)}<span class="version-chip">${escapeHtml(namespace.version ?? '未声明版本')}</span></div>
          <dl class="namespace-meta">${meta}</dl>
          <p class="empty-hint">内置/派生集合为只读；可复制为本地命名空间后编辑，或导出 JSON 后通过 CLI 编辑仓库。</p>
        </section>
        <section class="manage-panel">
          <h2 class="section-title">复制为本地命名空间</h2>
          <form class="manage-form" data-action="fork-namespace" data-prefix="${escapeHtml(prefix)}">
            <label class="filter-field"><span>新 prefix</span><input name="prefix" required placeholder="my-${escapeHtml(prefix)}" autocomplete="off" /></label>
            <label class="filter-field"><span>显示名称</span><input name="name" placeholder="${escapeHtml(namespace.name)}" autocomplete="off" /></label>
            <button type="submit" class="mini-button primary">复制到本地</button>
          </form>
        </section>
        <section class="help-links"><a class="mini-button" href="#/${encodeURIComponent(prefix)}">查看命名空间页面</a></section>`
      return
    }

    const entryRows = namespace.entries.map(entry => `<tr>
      <td><code>${escapeHtml(entry.name)}</code>${entry.isAlias
        ? ` <span class="badge alias">别名 → ${escapeHtml(entry.canonicalName)}</span>`
        : ''}${entry.hidden ? ' <span class="badge hidden">隐藏</span>' : ''}</td>
      <td>${formatNumber(entry.width)}×${formatNumber(entry.height)}</td>
      <td class="manage-row-actions">
        <button type="button" class="mini-button" data-action="toggle-hidden" data-prefix="${escapeHtml(prefix)}" data-name="${escapeHtml(entry.name)}">${entry.hidden ? '显示' : '隐藏'}</button>
        <button type="button" class="mini-button" data-action="delete-entry" data-prefix="${escapeHtml(prefix)}" data-name="${escapeHtml(entry.name)}">删除</button>
      </td>
    </tr>`).join('')
    const entryOptions = namespace.entries.map(entry => `<option value="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}${entry.isAlias
      ? ` (alias -> ${escapeHtml(entry.canonicalName)})`
      : ''}</option>`).join('')
    const iconOptions = namespace.icons.map(icon => `<option value="${escapeHtml(icon.name)}">${escapeHtml(icon.name)}</option>`).join('')
    const cliCommand = `pnpm iconify import ${prefix} ./${prefix}.iconify.json --mode create`
    view.innerHTML = `<nav class="breadcrumb"><a href="#/manage">← 命名空间管理</a></nav>
      <section class="namespace-header">
        <div class="namespace-title"><h1>${escapeHtml(namespace.name)}</h1><code class="prefix-chip">${escapeHtml(namespace.prefix)}</code>${renderSourceBadge('local')}<span class="version-chip">${escapeHtml(namespace.version ?? '未声明版本')}</span></div>
        <dl class="namespace-meta">${meta}</dl>
        <div class="manage-export-card ui-card">
          <div class="manage-export-head">
            <strong>导出与落库</strong>
            <div class="manage-row-actions">
              <button type="button" class="ui-button ui-button--sm ui-button--primary" data-action="export-namespace" data-prefix="${escapeHtml(prefix)}">导出 Iconify JSON</button>
              <button type="button" class="ui-button ui-button--sm" data-action="copy-cli" data-prefix="${escapeHtml(prefix)}">复制 CLI 落库命令</button>
            </div>
          </div>
          <p class="empty-hint">静态站点不直接写仓库：导出标准 JSON 后执行 <code>${escapeHtml(cliCommand)}</code>，再运行 <code>pnpm validate:sets</code> 并提交 PR。</p>
        </div>
      </section>
      <section class="manage-panel">
        <h2 class="section-title">元信息</h2>
        <form class="manage-form" data-action="edit-meta" data-prefix="${escapeHtml(prefix)}">
          <label class="filter-field"><span>名称</span><input name="name" value="${escapeHtml(namespace.name)}" required autocomplete="off" /></label>
          <label class="filter-field"><span>作者</span><input name="author" value="${escapeHtml(author.name)}" autocomplete="off" /></label>
          <label class="filter-field"><span>作者链接</span><input name="authorUrl" value="${escapeHtml(author.url)}" autocomplete="off" /></label>
          <label class="filter-field"><span>作者邮箱</span><input name="authorEmail" value="${escapeHtml(author.email)}" autocomplete="off" /></label>
          <label class="filter-field"><span>许可</span><input name="license" value="${escapeHtml(license.title)}" autocomplete="off" /></label>
          <label class="filter-field"><span>SPDX</span><input name="licenseSpdx" value="${escapeHtml(license.spdx)}" autocomplete="off" /></label>
          <label class="filter-field"><span>许可链接</span><input name="licenseUrl" value="${escapeHtml(license.url)}" autocomplete="off" /></label>
          <label class="filter-field"><span>分类</span><input name="category" value="${escapeHtml(namespace.category ?? '')}" autocomplete="off" /></label>
          <label class="filter-field"><span>标签（逗号分隔）</span><input name="tags" value="${escapeHtml(namespace.tags.join(', '))}" autocomplete="off" /></label>
          <label class="filter-field"><span>palette</span><select name="palette"><option value="false"${namespace.info.palette === false || namespace.info.palette === undefined
            ? ' selected'
            : ''}>单色</option><option value="true"${namespace.info.palette === true
            ? ' selected'
            : ''}>多色</option><option value="only"${namespace.info.palette === 'only'
            ? ' selected'
            : ''}>纯多色</option></select></label>
          <label class="filter-field"><span>默认宽度</span><input name="width" type="number" min="1" value="${formatNumber(namespace.width)}" /></label>
          <label class="filter-field"><span>默认高度</span><input name="height" type="number" min="1" value="${formatNumber(namespace.height)}" /></label>
          <button type="submit" class="mini-button primary">保存元信息</button>
        </form>
      </section>
      <section class="manage-panel">
        <h2 class="section-title">图标与别名（${namespace.iconCount} 图标 / ${namespace.aliasCount} 别名）</h2>
        <table class="manage-table"><thead><tr><th>条目</th><th>尺寸</th><th>操作</th></tr></thead><tbody>${entryRows || '<tr><td colspan="3" class="empty-hint">还没有条目，请添加图标。</td></tr>'}</tbody></table>
        <div class="manage-forms">
          <form class="manage-form" data-action="add-icon" data-prefix="${escapeHtml(prefix)}">
            <h3>添加 / 替换图标</h3>
            <label class="filter-field"><span>图标名</span><input name="name" required placeholder="例如 check" autocomplete="off" /></label>
            <label class="filter-field"><span>SVG 文件</span><input name="file" type="file" accept=".svg,image/svg+xml" required /></label>
            <label class="filter-field"><span>覆盖已有</span><input name="force" type="checkbox" /></label>
            <button type="submit" class="mini-button primary">添加图标</button>
          </form>
          <form class="manage-form" data-action="add-alias" data-prefix="${escapeHtml(prefix)}">
            <h3>添加 / 更新别名</h3>
            <label class="filter-field"><span>别名</span><input name="aliasName" required autocomplete="off" /></label>
            <label class="filter-field"><span>指向图标</span><select name="parent" required>${iconOptions}</select></label>
            <button type="submit" class="mini-button">保存别名</button>
          </form>
        </div>
      </section>
      <section class="manage-panel">
        <h2 class="section-title">编辑条目元数据 / 重命名</h2>
        <form class="manage-form" data-action="edit-entry" data-prefix="${escapeHtml(prefix)}">
          <label class="filter-field"><span>条目</span><select name="entry">${entryOptions}</select></label>
          <label class="filter-field"><span>重命名为</span><input name="rename" placeholder="留空保持不变" autocomplete="off" /></label>
          <label class="filter-field"><span>rotate</span><select name="rotate"><option value="">不修改</option><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
          <label class="filter-field"><span>宽度</span><input name="width" type="number" min="1" placeholder="不修改" /></label>
          <label class="filter-field"><span>高度</span><input name="height" type="number" min="1" placeholder="不修改" /></label>
          <label class="filter-field"><span>重置宽度</span><input name="resetWidth" type="checkbox" /></label>
          <label class="filter-field"><span>重置高度</span><input name="resetHeight" type="checkbox" /></label>
          <label class="filter-field"><span>hidden</span><select name="hidden">${flagOptions()}</select></label>
          <label class="filter-field"><span>hFlip</span><select name="hFlip">${flagOptions()}</select></label>
          <label class="filter-field"><span>vFlip</span><select name="vFlip">${flagOptions()}</select></label>
          <button type="submit" class="mini-button primary">应用条目修改</button>
        </form>
      </section>
      <section class="manage-panel manage-danger">
        <h2 class="section-title">危险区</h2>
        <p class="empty-hint">删除本地命名空间会移除其中全部图标与别名，且不可撤销；如需保留请先导出 Iconify JSON。</p>
        <button type="button" class="ui-button ui-button--danger" data-action="delete-namespace" data-prefix="${escapeHtml(prefix)}">删除命名空间</button>
      </section>`
  }

  async function handleManageSubmit(form: HTMLFormElement): Promise<void> {
    clearFormErrors(form)
    const action = form.getAttribute('data-action') ?? ''
    const formPrefix = form.getAttribute('data-prefix') ?? ''
    try {
      if (action === 'create-namespace') {
        const prefix = formText(form, 'prefix').trim()
        const error = validateLocalNamespacePrefix(prefix, {
          builtinPrefixes: builtinPrefixes(),
          records: localRecords,
        })
        if (error) {
          setFieldError(form, 'prefix', error)
          showToast(error)
          return
        }
        const width = Number(formText(form, 'width'))
        const height = Number(formText(form, 'height'))
        if (!Number.isFinite(width) || width <= 0) {
          setFieldError(form, 'width', '默认宽度必须是大于 0 的数字')
          return
        }
        if (!Number.isFinite(height) || height <= 0) {
          setFieldError(form, 'height', '默认高度必须是大于 0 的数字')
          return
        }
        const paletteValue = formText(form, 'palette')
        const record = createLocalNamespaceRecord({
          prefix,
          ...(formText(form, 'name').trim()
            ? {
                name: formText(form, 'name').trim(),
              }
            : {}),
          ...(formText(form, 'author').trim()
            ? {
                author: formText(form, 'author').trim(),
              }
            : {}),
          ...(formText(form, 'license').trim()
            ? {
                license: formText(form, 'license').trim(),
              }
            : {}),
          ...(formText(form, 'category').trim()
            ? {
                category: formText(form, 'category').trim(),
              }
            : {}),
          tags: formText(form, 'tags').split(',').map(tag => tag.trim()).filter(Boolean),
          palette: paletteValue === 'true'
            ? true
            : paletteValue === 'only'
              ? 'only'
              : false,
          width,
          height,
        })
        if (commitLocalRecords(upsertLocalNamespaceRecord(localRecords, record), `已创建本地命名空间 ${prefix}`))
          window.location.hash = buildSiteHash({ view: 'manage-namespace', prefix })
        return
      }
      if (action === 'import-json') {
        const prefix = formText(form, 'prefix').trim()
        const error = validateLocalNamespacePrefix(prefix, {
          builtinPrefixes: builtinPrefixes(),
          records: localRecords,
        })
        if (error) {
          setFieldError(form, 'prefix', error)
          return
        }
        const file = formFiles(form, 'file')[0]
        if (!file) {
          showToast('请选择 Iconify JSON 文件')
          return
        }
        const text = await readFileText(file)
        let parsed: unknown
        try {
          parsed = JSON.parse(text)
        }
        catch (error) {
          showToast(`解析 JSON 失败：${error instanceof Error
            ? error.message
            : String(error)}`)
          return
        }
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          showToast('Iconify JSON 根必须是对象')
          return
        }
        const candidate: Record<string, unknown> = { ...(parsed as Record<string, unknown>), prefix }
        if (candidate.width === undefined)
          candidate.width = 24
        if (candidate.height === undefined)
          candidate.height = 24
        const manifest = parseNamespaceJson(candidate, { expectedPrefix: prefix, path: file.name })
        const record = { prefix, manifest }
        const iconCount = Object.keys(manifest.icons).length
        const aliasCount = Object.keys(manifest.aliases ?? {}).length
        openConfirm({
          title: '确认导入 Iconify JSON',
          message: `将把 ${file.name} 导入为本地命名空间 "${prefix}"（${iconCount} 个图标、${aliasCount} 个别名）。`,
          confirmLabel: '确认导入',
          onConfirm: () => {
            if (commitLocalRecords(upsertLocalNamespaceRecord(localRecords, record), `已导入本地命名空间 ${prefix}`))
              window.location.hash = buildSiteHash({ view: 'manage-namespace', prefix })
          },
        })
        return
      }
      if (action === 'import-svgs') {
        const prefix = formText(form, 'prefix').trim()
        const error = validateLocalNamespacePrefix(prefix, {
          builtinPrefixes: builtinPrefixes(),
          records: localRecords,
        })
        if (error) {
          setFieldError(form, 'prefix', error)
          return
        }
        const files = formFiles(form, 'files')
        if (files.length === 0) {
          showToast('请选择至少一个 SVG 文件')
          return
        }
        let record = createLocalNamespaceRecord({ prefix, name: prefix })
        let manifest = record.manifest
        for (const file of files) {
          const name = file.name.replace(/\.svg$/i, '')
          const svg = await readFileText(file)
          const applied = setNamespaceIcon(manifest, { name, svg })
          manifest = applied.manifest
          record = { ...record, manifest }
        }
        const names = files.map(file => file.name.replace(/\.svg$/i, '')).join(', ')
        openConfirm({
          title: '确认导入 SVG',
          message: `将 ${files.length} 个 SVG（${names}）导入为本地命名空间 "${prefix}"。`,
          confirmLabel: '确认导入',
          onConfirm: () => {
            if (commitLocalRecords(upsertLocalNamespaceRecord(localRecords, record), `已导入 ${files.length} 个 SVG 到 ${prefix}`))
              window.location.hash = buildSiteHash({ view: 'manage-namespace', prefix })
          },
        })
        return
      }
      if (action === 'fork-namespace') {
        const targetPrefix = formText(form, 'prefix').trim()
        const error = validateLocalNamespacePrefix(targetPrefix, {
          builtinPrefixes: builtinPrefixes(),
          records: localRecords,
        })
        if (error) {
          setFieldError(form, 'prefix', error)
          return
        }
        const source = findNamespace(data, formPrefix)
        if (!source) {
          showToast('源命名空间不存在')
          return
        }
        const manifest = manifestFromPreview(source, targetPrefix, formText(form, 'name').trim())
        const issues = validateIconifyData(manifest, { expectedPrefix: targetPrefix })
        if (issues.length > 0) {
          showToast(`无法复制为本地命名空间：${issues[0]?.message}`)
          return
        }
        const record: LocalNamespaceRecord = { prefix: targetPrefix, manifest }
        if (commitLocalRecords(upsertLocalNamespaceRecord(localRecords, record), `已复制 ${formPrefix} 为本地 ${targetPrefix}`))
          window.location.hash = buildSiteHash({ view: 'manage-namespace', prefix: targetPrefix })
        return
      }
      if (action === 'edit-meta') {
        const record = localRecord(formPrefix)
        if (!record) {
          showToast('本地命名空间不存在')
          return
        }
        const width = Number(formText(form, 'width'))
        const height = Number(formText(form, 'height'))
        if (!Number.isFinite(width) || width <= 0) {
          setFieldError(form, 'width', '默认宽度必须是大于 0 的数字')
          return
        }
        if (!Number.isFinite(height) || height <= 0) {
          setFieldError(form, 'height', '默认高度必须是大于 0 的数字')
          return
        }
        const paletteValue = formText(form, 'palette')
        const tagsText = formText(form, 'tags').trim()
        const updated = updateNamespaceManifestMeta(record.manifest, {
          name: formText(form, 'name'),
          author: optionalMetaValue(formText(form, 'author')),
          authorUrl: optionalMetaValue(formText(form, 'authorUrl')),
          authorEmail: optionalMetaValue(formText(form, 'authorEmail')),
          license: optionalMetaValue(formText(form, 'license')),
          licenseSpdx: optionalMetaValue(formText(form, 'licenseSpdx')),
          licenseUrl: optionalMetaValue(formText(form, 'licenseUrl')),
          category: optionalMetaValue(formText(form, 'category')),
          tags: tagsText === ''
            ? null
            : tagsText.split(',').map(tag => tag.trim()).filter(Boolean),
          palette: paletteValue === 'true'
            ? true
            : paletteValue === 'only'
              ? 'only'
              : false,
          width,
          height,
        })
        const next = {
          ...record,
          manifest: updated.manifest,
          updatedAt: new Date().toISOString(),
        }
        commitLocalRecords(upsertLocalNamespaceRecord(localRecords, next), '已保存元信息')
        return
      }
      if (action === 'edit-entry') {
        const record = localRecord(formPrefix)
        if (!record) {
          showToast('本地命名空间不存在')
          return
        }
        const name = formText(form, 'entry')
        const patch: Parameters<typeof updateNamespaceEntry>[1]['patch'] = {}
        const rename = formText(form, 'rename').trim()
        if (rename && rename !== name)
          patch.rename = rename
        const rotate = formText(form, 'rotate')
        if (rotate !== '')
          patch.rotate = Number(rotate)
        if (formChecked(form, 'resetWidth'))
          patch.width = null
        else if (formText(form, 'width').trim() !== '')
          patch.width = Number(formText(form, 'width'))
        if (formChecked(form, 'resetHeight'))
          patch.height = null
        else if (formText(form, 'height').trim() !== '')
          patch.height = Number(formText(form, 'height'))
        for (const key of ['hidden', 'hFlip', 'vFlip'] as const) {
          const value = formText(form, key)
          if (value === 'true')
            patch[key] = true
          else if (value === 'false')
            patch[key] = false
        }
        if (Object.keys(patch).length === 0) {
          showToast('请至少修改一个字段')
          return
        }
        const updated = updateNamespaceEntry(record.manifest, { name, patch })
        const next = {
          ...record,
          manifest: updated.manifest,
          updatedAt: new Date().toISOString(),
        }
        commitLocalRecords(upsertLocalNamespaceRecord(localRecords, next), '已更新条目')
        return
      }
      if (action === 'add-icon') {
        const record = localRecord(formPrefix)
        if (!record) {
          showToast('本地命名空间不存在')
          return
        }
        const name = formText(form, 'name').trim()
        const file = formFiles(form, 'file')[0]
        if (!file) {
          showToast('请选择 SVG 文件')
          return
        }
        const svg = await readFileText(file)
        const updated = setNamespaceIcon(record.manifest, {
          name,
          svg,
          force: formChecked(form, 'force'),
        })
        const next = {
          ...record,
          manifest: updated.manifest,
          updatedAt: new Date().toISOString(),
        }
        commitLocalRecords(upsertLocalNamespaceRecord(localRecords, next), `已保存图标 ${name}`)
        return
      }
      if (action === 'add-alias') {
        const record = localRecord(formPrefix)
        if (!record) {
          showToast('本地命名空间不存在')
          return
        }
        const aliasName = formText(form, 'aliasName').trim()
        const parent = formText(form, 'parent')
        const updated = upsertNamespaceAlias(record.manifest, { aliasName, parent })
        const next = {
          ...record,
          manifest: updated.manifest,
          updatedAt: new Date().toISOString(),
        }
        commitLocalRecords(upsertLocalNamespaceRecord(localRecords, next), `已保存别名 ${aliasName}`)
      }
    }
    catch (error) {
      manageError('操作', error)
    }
  }

  function renderActiveFilterChips(scope: 'home' | 'collection' | 'namespace'): string {
    const chips: string[] = []
    const addChip = (key: string, label: string, value: string): void => {
      chips.push(`<button type="button" class="ui-chip active-filter" data-action="clear-filter" data-scope="${scope}" data-key="${key}" aria-label="移除筛选 ${escapeHtml(label)}：${escapeHtml(value)}">${escapeHtml(label)}：${escapeHtml(value)} <span aria-hidden="true">×</span></button>`)
    }
    if (scope === 'home') {
      if (homeQuery.trim() !== '')
        addChip('query', '搜索', homeQuery.trim())
      if (homeCategory)
        addChip('category', '分类', homeCategory)
      if (homeTag)
        addChip('tag', '标签', homeTag)
      if (homePalette)
        addChip('palette', '色彩', homePalette)
      if (homeLicense)
        addChip('license', '许可', homeLicense)
    }
    else if (scope === 'collection') {
      if (collectionQuery.trim() !== '')
        addChip('query', '搜索', collectionQuery.trim())
      if (collectionKind !== 'all') {
        addChip('kind', '类型', collectionKind === 'icons'
          ? '仅图标'
          : '仅别名')
      }
      const state = collectionFilterState('collection')
      if (state.categories.length > 0)
        addChip('category', '分类', state.categories.join('、'))
      if (state.variants.length > 0)
        addChip('variant', '变体', state.variants.join('、'))
      if (collectionTag)
        addChip('tag', '标签', collectionTag)
      if (collectionPalette)
        addChip('palette', '色彩', collectionPalette)
      if (collectionLicense)
        addChip('license', '许可', collectionLicense)
    }
    else {
      if (namespaceQuery.trim() !== '')
        addChip('query', '搜索', namespaceQuery.trim())
      if (namespaceKind !== 'all') {
        addChip('kind', '类型', namespaceKind === 'icons'
          ? '仅图标'
          : '仅别名')
      }
      const state = collectionFilterState('namespace')
      if (state.categories.length > 0)
        addChip('category', '分类', state.categories.join('、'))
      if (state.variants.length > 0)
        addChip('variant', '变体', state.variants.join('、'))
    }
    if (chips.length === 0)
      return ''
    return `<div class="active-filters" data-role="active-filters" aria-label="当前筛选">${chips.join('')}</div>`
  }

  function renderHomeHeroActions(): string {
    return `<div class="hero-actions" aria-label="快捷操作">
      <a class="ui-button ui-button--primary" href="#/icons">浏览全部图标</a>
      <a class="ui-button" href="#/manage">管理命名空间</a>
      <a class="ui-button ui-button--ghost" href="draw/">打开 Draw</a>
      <a class="ui-button ui-button--ghost" href="compose/">打开 Compose</a>
    </div>`
  }

  function renderHomeView(): void {
    if (data.namespaces.length === 0) {
      view.innerHTML = `<section class="hero">
        <h1>命名空间</h1>
        <p class="hero-lead">还没有可预览的命名空间。</p>
        <p class="empty-hint">请在仓库 <code>sets/&lt;prefix&gt;/iconify.json</code> 添加命名空间后重新构建站点。</p>
        ${renderEditorEntries()}
      </section>`
      return
    }
    view.innerHTML = `<section class="hero">
      <h1>命名空间</h1>
      <p class="hero-lead">浏览 iconsome 的 Iconify 命名空间与图标，支持搜索、预览与复制引用；也可在浏览器本地创建、导入和编辑命名空间，再导出标准 Iconify JSON 落库。</p>
      ${renderHomeHeroActions()}
      ${renderEditorEntries()}
      <div class="stats">
        <span class="stat"><strong>${data.namespaces.length}</strong> 个命名空间</span>
        <span class="stat"><strong>${data.iconCount}</strong> 个图标</span>
        <span class="stat"><strong>${data.aliasCount}</strong> 个别名</span>
      </div>
      <div class="search-box">
        <input type="search" class="ui-input" data-role="site-search" value="${escapeHtml(homeQuery)}" placeholder="搜索全部图标（名称 / 别名 / 分类 / 标签；支持 -排除与 \"短语\"）" aria-label="搜索全部图标" autocomplete="off" />
      </div>
      ${renderHomeFilters()}
    </section>
    <section class="home-content" data-role="home-content"></section>`
    renderHomeContent()
  }

  function renderEditorEntries(): string {
    return `<div class="editor-entry-grid" aria-label="编辑器入口">
      <a class="editor-entry" href="draw/">
        <strong>单图标编辑器</strong>
        <span>绘制、调整并导出单个 SVG 图标</span>
      </a>
      <a class="editor-entry" href="compose/">
        <strong>造字工作台</strong>
        <span>用表达式组合图标、保存派生字并回到站点预览</span>
      </a>
    </div>`
  }

  function renderPaletteOptions(value: SitePaletteFilter): string {
    const options: Array<[SitePaletteFilter, string]> = [
      ['', '全部'],
      ['palette', '多色'],
      ['mono', '单色'],
      ['only', '纯多色'],
    ]
    return options.map(([option, label]) => `<option value="${option}"${option === value
      ? ' selected'
      : ''}>${label}</option>`).join('')
  }

  function renderSortOptions(value: SiteNamespaceSort): string {
    const options: Array<[SiteNamespaceSort, string]> = [
      ['name', '名称'],
      ['icons', '图标数'],
      ['aliases', '别名数'],
      ['total', '条目总数'],
    ]
    return options.map(([option, label]) => `<option value="${option}"${option === value
      ? ' selected'
      : ''}>${label}</option>`).join('')
  }

  function renderHomeFilters(): string {
    const categories = listSiteCategories(data)
    const tags = listSiteTags(data)
    const licenses = listSiteLicenses(data)
    const active = homeFiltersActive()
    return `<div class="filter-bar" data-role="home-filters">
      <label class="filter-field">
        <span>分类</span>
        <select data-filter="home-category" aria-label="按分类筛选">
          <option value="">全部分类</option>
          ${categories.map(category => `<option value="${escapeHtml(category)}"${category === homeCategory
            ? ' selected'
            : ''}>${escapeHtml(category)}</option>`).join('')}
        </select>
      </label>
      <label class="filter-field">
        <span>标签</span>
        <select data-filter="home-tag" aria-label="按标签筛选">
          <option value="">全部标签</option>
          ${tags.map(tag => `<option value="${escapeHtml(tag)}"${tag === homeTag
            ? ' selected'
            : ''}>${escapeHtml(tag)}</option>`).join('')}
        </select>
      </label>
      <label class="filter-field">
        <span>色彩</span>
        <select data-filter="home-palette" aria-label="按 palette 筛选">${renderPaletteOptions(homePalette)}</select>
      </label>
      <label class="filter-field">
        <span>许可</span>
        <select data-filter="home-license" aria-label="按许可筛选">
          <option value="">全部许可</option>
          ${licenses.map(license => `<option value="${escapeHtml(license)}"${license === homeLicense
            ? ' selected'
            : ''}>${escapeHtml(license)}</option>`).join('')}
        </select>
      </label>
      <label class="filter-field">
        <span>排序</span>
        <select data-filter="home-sort" aria-label="命名空间排序">${renderSortOptions(homeSort)}</select>
      </label>
      <button type="button" class="mini-button" data-action="clear-home-filters"${active
        ? ''
        : ' disabled'}>清除筛选</button>
    </div>`
  }

  function homeFiltersActive(): boolean {
    return homeQuery.trim() !== '' || homeCategory !== '' || homeTag !== '' || homePalette !== '' || homeLicense !== ''
  }

  function syncHomeFilterControls(): void {
    const clearButton = view.querySelector<HTMLButtonElement>('[data-action="clear-home-filters"]')
    if (clearButton)
      clearButton.disabled = !homeFiltersActive()
    const categorySelect = view.querySelector<HTMLSelectElement>('[data-filter="home-category"]')
    if (categorySelect && categorySelect.value !== homeCategory)
      categorySelect.value = homeCategory
    const tagSelect = view.querySelector<HTMLSelectElement>('[data-filter="home-tag"]')
    if (tagSelect && tagSelect.value !== homeTag)
      tagSelect.value = homeTag
    const paletteSelect = view.querySelector<HTMLSelectElement>('[data-filter="home-palette"]')
    if (paletteSelect && paletteSelect.value !== homePalette)
      paletteSelect.value = homePalette
    const licenseSelect = view.querySelector<HTMLSelectElement>('[data-filter="home-license"]')
    if (licenseSelect && licenseSelect.value !== homeLicense)
      licenseSelect.value = homeLicense
    const sortSelect = view.querySelector<HTMLSelectElement>('[data-filter="home-sort"]')
    if (sortSelect && sortSelect.value !== homeSort)
      sortSelect.value = homeSort
  }

  function renderHomeContent(): void {
    const container = view.querySelector<HTMLElement>('[data-role="home-content"]')
    if (!container)
      return
    syncHomeFilterControls()
    if (!homeFiltersActive()) {
      const sorted = sortSiteNamespaces(data.namespaces, homeSort)
      container.innerHTML = `<h2 class="section-title">全部命名空间</h2><div class="namespace-grid">${sorted.map(renderNamespaceCard).join('')}</div>`
      return
    }
    const results = searchSiteIcons(data, homeQuery, {
      category: homeCategory || undefined,
      tag: homeTag || undefined,
      palette: homePalette || undefined,
      license: homeLicense || undefined,
    })
    const filters = [
      homeCategory
        ? `分类：${homeCategory}`
        : '',
      homeTag
        ? `标签：${homeTag}`
        : '',
      homePalette
        ? `色彩：${homePalette}`
        : '',
      homeLicense
        ? `许可：${homeLicense}`
        : '',
    ].filter(Boolean)
    const queryNote = homeQuery.trim() === ''
      ? ''
      : `搜索：「${homeQuery.trim()}」`
    const details = [
      queryNote,
      ...filters,
    ].filter(Boolean).join(' · ')
    container.innerHTML = `${renderActiveFilterChips('home')}<div class="results-meta" data-role="results-meta" role="status" aria-live="polite">找到 ${results.length} 个图标${details
      ? ` · ${escapeHtml(details)}`
      : ''}</div>${renderIconGrid(results, true)}`
  }

  function renderCollectionFilters(scope: 'collection' | 'namespace', prefix?: string): string {
    const taxonomy = collectionTaxonomy(prefix)
    const state = collectionFilterState(scope)
    const activeCategories = state.categories
    const activeVariants = state.variants
    const active = collectionFiltersActive(scope)
    return `<div class="collection-filters" data-role="collection-filters" data-filter-scope="${scope}">
      <div class="collection-filter-row" role="group" aria-label="按分类筛选">
        <span class="collection-filter-label">分类</span>
        <div class="filter-pills">
          <button type="button" class="filter-pill" data-collection-category="" aria-pressed="${activeCategories.length === 0}">全部</button>
          ${taxonomy.categories.map(item => `<button type="button" class="filter-pill" data-collection-category="${escapeHtml(item.name)}" aria-pressed="${activeCategories.includes(item.name)}">${escapeHtml(item.name)}<span class="filter-pill-count">${item.count}</span></button>`).join('')}
        </div>
      </div>
      ${taxonomy.variants.length > 0
        ? `<div class="collection-filter-row" role="group" aria-label="按变体筛选">
        <span class="collection-filter-label">变体</span>
        <div class="filter-pills">
          <button type="button" class="filter-pill" data-collection-variant="" aria-pressed="${activeVariants.length === 0}">全部</button>
          ${taxonomy.variants.map(item => `<button type="button" class="filter-pill" data-collection-variant="${escapeHtml(item.name)}" aria-pressed="${activeVariants.includes(item.name)}">${escapeHtml(item.name)}<span class="filter-pill-count">${item.count}</span></button>`).join('')}
        </div>
      </div>`
        : ''}
      <div class="collection-filter-actions">
        <button type="button" class="mini-button" data-action="clear-collection-filters"${active
          ? ''
          : ' disabled'}>清除筛选</button>
      </div>
    </div>`
  }

  function collectionFiltersActive(scope: 'collection' | 'namespace' = 'collection'): boolean {
    if (scope === 'namespace')
      return namespaceQuery.trim() !== '' || namespaceCategory !== '' || namespaceVariant !== '' || namespaceKind !== 'all'
    return collectionQuery.trim() !== '' || collectionCategory !== '' || collectionVariant !== '' || collectionKind !== 'all' || collectionTag !== '' || collectionPalette !== '' || collectionLicense !== ''
  }

  function renderCollectionView(): void {
    if (data.namespaces.length === 0) {
      view.innerHTML = `<section class="collection-header">
        <nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
        <div class="collection-heading"><h1>全部图标</h1></div>
        <p class="empty-hint">还没有可浏览的图标。</p>
      </section>`
      return
    }
    const graphNamespace = graphNamespaceForCollection()
    view.innerHTML = `<section class="collection-header">
      <div class="collection-heading">
        <div class="collection-title-row">
          <nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
          <h1>全部图标</h1>
          ${graphNamespace
            ? `<a class="mini-button namespace-graph-link" href="${buildSiteHash({
              view: 'namespace',
              prefix: graphNamespace.prefix,
              query: { view: 'graph' },
            })}" title="Fisheye graph（图标关系图谱）">Fisheye graph</a>`
            : ''}
        </div>
        <div class="results-meta" data-role="results-meta" role="status" aria-live="polite"></div>
      </div>
      <div class="search-box collection-search">
        <input type="search" class="ui-input" data-role="site-search" value="${escapeHtml(collectionQuery)}" placeholder="搜索全部图标（名称 / 引用；支持 -排除与 "短语"）" aria-label="搜索全部图标" autocomplete="off" />
      </div>
      ${renderCollectionFilters('collection')}
      <div data-role="collection-chips"></div>
    </section>
    <div data-role="collection-results"></div>`
    refreshCollectionResults()
  }

  function renderNamespaceCollectionView(namespace: SiteNamespace): void {
    view.innerHTML = `<section class="collection-header">
      <div class="collection-heading">
        <div class="collection-title-row">
          <nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
          <h1>${escapeHtml(namespace.name)}</h1>
          <code class="prefix-chip">${escapeHtml(namespace.prefix)}</code>
          <button type="button" class="mini-button namespace-graph-link" data-action="open-graph" title="Fisheye graph（图标关系图谱）">Fisheye graph</button>
          ${namespace.source === 'local'
            ? ''
            : `<a class="mini-button namespace-compose-link" href="${resolveSiteAssetUrl(window.location.href, buildComposeEditorPath({ namespace: namespace.prefix }))}">在 Compose 中打开</a>`}
        </div>
        <div class="results-meta" data-role="results-meta" role="status" aria-live="polite"></div>
      </div>
      <div class="search-box collection-search">
        <input type="search" class="ui-input" data-role="site-search" value="${escapeHtml(namespaceQuery)}" placeholder="在 ${escapeHtml(namespace.prefix)} 中搜索（名称 / 引用；支持 -排除与 "短语"）" aria-label="在命名空间中搜索图标" autocomplete="off" />
      </div>
      ${renderCollectionFilters('namespace', namespace.prefix)}
      <div data-role="namespace-chips"></div>
    </section>
    <div data-role="namespace-results"></div>`
    refreshNamespaceCollectionResults(namespace)
  }

  function refreshCleanCollectionResults(scope: 'collection' | 'namespace', namespace?: SiteNamespace): void {
    const state = collectionFilterState(scope)
    const activeCategories = state.categories
    const activeVariants = state.variants
    const clearButton = view.querySelector<HTMLButtonElement>('[data-action="clear-collection-filters"]')
    if (clearButton)
      clearButton.disabled = !collectionFiltersActive(scope)
    for (const button of view.querySelectorAll<HTMLButtonElement>('[data-collection-category]')) {
      const value = button.getAttribute('data-collection-category') ?? ''
      button.setAttribute('aria-pressed', String(value === ''
        ? activeCategories.length === 0
        : activeCategories.includes(value)))
    }
    for (const button of view.querySelectorAll<HTMLButtonElement>('[data-collection-variant]')) {
      const value = button.getAttribute('data-collection-variant') ?? ''
      button.setAttribute('aria-pressed', String(value === ''
        ? activeVariants.length === 0
        : activeVariants.includes(value)))
    }

    const query = scope === 'namespace'
      ? namespaceQuery
      : collectionQuery
    const kind = scope === 'namespace'
      ? namespaceKind
      : collectionKind
    const baseResults = searchSiteIcons(data, query, namespace
      ? { namespace: namespace.prefix }
      : {})
    const visibleBase = baseResults.filter(icon => kind === 'aliases'
      ? icon.isAlias && !icon.hidden
      : !icon.isAlias && !icon.hidden)
    const results = visibleBase.filter((icon) => {
      if (activeCategories.length > 0) {
        const categories = collectionIconTaxonomy(icon).categories
        if (!activeCategories.some(category => categories.includes(category)))
          return false
      }
      if (activeVariants.length > 0) {
        const variant = collectionIconTaxonomy(icon).variant
        if (!variant || !activeVariants.includes(variant))
          return false
      }
      return true
    })
    const entries = namespace
      ? namespace.entries
      : data.namespaces.flatMap(item => item.entries)
    const totalBase = entries.filter(icon => kind === 'aliases'
      ? icon.isAlias && !icon.hidden
      : !icon.isAlias && !icon.hidden).length
    const meta = view.querySelector<HTMLElement>('[data-role="results-meta"]')
    if (meta) {
      meta.textContent = collectionFiltersActive(scope)
        ? `匹配 ${results.length} / ${totalBase} 个图标`
        : `共 ${results.length} 个图标`
    }
    const chips = view.querySelector<HTMLElement>(`[data-role="${scope === 'namespace'
      ? 'namespace-chips'
      : 'collection-chips'}"]`)
    if (chips)
      chips.innerHTML = renderActiveFilterChips(scope)
    const container = view.querySelector<HTMLElement>(`[data-role="${scope === 'namespace'
      ? 'namespace-results'
      : 'collection-results'}"]`)
    if (container)
      container.innerHTML = renderIconGrid(results, scope === 'collection', true)
  }

  function refreshCollectionResults(): void {
    refreshCleanCollectionResults('collection')
  }

  function refreshNamespaceCollectionResults(namespace: SiteNamespace): void {
    refreshCleanCollectionResults('namespace', namespace)
  }

  function renderNamespaceView(namespace: SiteNamespace): void {
    const meta = describeNamespace(namespace)
    view.innerHTML = `<nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
      <section class="namespace-header">
        <div class="namespace-title">
          <h1>${escapeHtml(namespace.name)}</h1>
          <code class="prefix-chip">${escapeHtml(namespace.prefix)}</code>
          ${renderSourceBadge(namespace.source)}
          <span class="version-chip">${escapeHtml(namespace.version ?? '未声明版本')}</span>
          <button type="button" class="mini-button namespace-graph-link" data-action="open-graph" title="Fisheye graph（图标关系图谱）">Fisheye graph</button>
          ${namespace.source === 'local'
            ? ''
            : `<a class="mini-button namespace-compose-link" href="${resolveSiteAssetUrl(window.location.href, buildComposeEditorPath({ namespace: namespace.prefix }))}">在 Compose 中打开</a>`}
        </div>
        <dl class="namespace-meta">
          ${meta.map(item => `<div><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`).join('')}
        </dl>
        ${namespace.info.tags && namespace.info.tags.length > 0
          ? `<div class="tag-list">${namespace.info.tags.map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}</div>`
          : ''}
      </section>
      <div class="search-box">
        <input type="search" class="ui-input" data-role="site-search" value="${escapeHtml(namespaceQuery)}" placeholder="在 ${escapeHtml(namespace.prefix)} 中搜索（名称 / 别名 / 标签）" aria-label="在命名空间中搜索图标" autocomplete="off" />
      </div>
      <div class="collection-toolbar" data-role="namespace-filters" role="group" aria-label="图标集合筛选">
        <button type="button" class="filter-chip" data-kind="all" aria-pressed="true">全部 (${namespace.entries.length})</button>
        <button type="button" class="filter-chip" data-kind="icons" aria-pressed="false">图标 (${namespace.iconCount})</button>
        <button type="button" class="filter-chip" data-kind="aliases" aria-pressed="false">别名 (${namespace.aliasCount})</button>
      </div>
      <div class="results-meta" data-role="results-meta" role="status" aria-live="polite"></div>
      <div data-role="namespace-results"></div>`
    refreshResults()
  }

  function renderMissingNamespace(prefix: string): void {
    view.innerHTML = `<nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
      <section class="empty-panel">
        <h1>未找到命名空间</h1>
        <p>没有找到 prefix 为 <code>${escapeHtml(prefix)}</code> 的命名空间。</p>
        <p><a class="mini-button" href="${buildSiteHash({ view: 'home' })}">返回命名空间列表</a></p>
      </section>`
  }

  function refreshResults(): void {
    clearRelatedHighlight()
    if (!ensureCurrentRouteDataLoaded())
      return
    if (route.view === 'namespace' && namespaceGraph) {
      if (graphHandle) {
        const namespace = findNamespace(data, route.prefix)
        if (namespace)
          graphHandle.updateSearch(namespaceQuery, graphSearchMatchesFor(namespace))
      }
      return
    }
    if (route.view === 'home') {
      renderHomeContent()
      return
    }
    if (route.view === 'collection') {
      refreshCollectionResults()
      return
    }
    if (route.view !== 'namespace')
      return
    const namespace = findNamespace(data, route.prefix)
    if (!namespace)
      return
    if (namespaceUsesCollectionUI(namespace)) {
      refreshNamespaceCollectionResults(namespace)
      return
    }
    const results = searchSiteIcons(data, namespaceQuery, {
      namespace: namespace.prefix,
      kind: namespaceKind,
    })
    for (const button of view.querySelectorAll<HTMLButtonElement>('[data-kind]')) {
      const kind = button.getAttribute('data-kind')
      button.setAttribute('aria-pressed', String(kind === namespaceKind))
    }
    const meta = view.querySelector<HTMLElement>('[data-role="results-meta"]')
    if (meta) {
      if (namespaceQuery.trim() === '' && namespaceKind === 'all') {
        meta.textContent = `共 ${namespace.entries.length} 个图标（${namespace.iconCount} 图标 + ${namespace.aliasCount} 别名）`
      }
      else {
        const kindLabel = namespaceKind === 'icons'
          ? ' · 仅图标'
          : namespaceKind === 'aliases'
            ? ' · 仅别名'
            : ''
        meta.textContent = `匹配 ${results.length} / ${namespace.entries.length} 个图标${kindLabel}`
      }
    }
    const container = view.querySelector<HTMLElement>('[data-role="namespace-results"]')
    if (container)
      container.innerHTML = renderIconGrid(results, false)
  }

  function renderIconGrid(icons: SiteIcon[], showNamespace: boolean, clean = false): string {
    if (icons.length === 0) {
      return `<div class="ui-empty" role="status"><strong>没有匹配的图标</strong><span>可以调整搜索词或清除筛选条件后重试。</span></div>`
    }
    return `<div class="icon-grid${clean ? ' icon-grid--clean' : ''}">${icons.map(icon => renderIconTile(icon, showNamespace, clean)).join('')}</div>`
  }

  function renderIconTile(icon: SiteIcon, showNamespace: boolean, clean = false): string {
    if (clean) {
      const taxonomy = collectionIconTaxonomy(icon)
      const detailParts = [
        ...taxonomy.categories,
        taxonomy.variant ?? '',
      ].filter(Boolean)
      const label = `${icon.reference}${detailParts.length > 0
        ? ` · ${detailParts.join(' · ')}`
        : ''}`
      return `<button type="button" class="icon-tile icon-tile--clean" data-reference="${escapeHtml(icon.reference)}" data-tooltip="${escapeHtml(icon.name)}" aria-label="${escapeHtml(label)}">
      <span class="icon-preview" aria-hidden="true">${icon.svg}</span>
    </button>`
    }
    const badges: string[] = []
    if (icon.isAlias)
      badges.push(`<span class="badge alias" title="别名 → ${escapeHtml(icon.canonicalName)}">别名</span>`)
    if (icon.hidden)
      badges.push('<span class="badge hidden">隐藏</span>')
    if (showNamespace)
      badges.push(`<span class="badge prefix">${escapeHtml(icon.namespace)}</span>`)
    return `<button type="button" class="icon-tile" data-reference="${escapeHtml(icon.reference)}" title="${escapeHtml(`${icon.reference}（${formatNumber(icon.width)}×${formatNumber(icon.height)}）`)}">
      <span class="icon-preview" aria-hidden="true">${icon.svg}</span>
      <span class="icon-name">${escapeHtml(icon.name)}</span>
      <span class="icon-badges">${badges.join('')}</span>
    </button>`
  }

  function renderSourceBadge(source: SiteNamespaceSource): string {
    if (source === 'builtin')
      return ''
    return `<span class="badge source-${source}">${source === 'local'
      ? '本地'
      : '派生'}</span>`
  }

  function renderNamespaceCard(namespace: SiteNamespace): string {
    const meta = describeNamespace(namespace)
    const previews = namespace.entries.slice(0, 6).map(icon => `<span class="card-icon" aria-hidden="true">${icon.svg}</span>`).join('')
    const author = meta.find(item => item.label === '作者')?.value ?? ''
    const license = meta.find(item => item.label === '许可')?.value ?? ''
    const tags = namespace.info.tags && namespace.info.tags.length > 0
      ? `<span class="card-tags">${namespace.info.tags.slice(0, 4).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}</span>`
      : ''
    return `<a class="namespace-card" href="${buildSiteHash({ view: 'namespace', prefix: namespace.prefix })}">
      <span class="card-head">
        <span class="prefix-chip">${escapeHtml(namespace.prefix)}</span>
        ${renderSourceBadge(namespace.source)}
        <span class="version-chip">${escapeHtml(namespace.version ?? '未声明版本')}</span>
      </span>
      <span class="card-title">${escapeHtml(namespace.name)}</span>
      <span class="card-meta">${namespace.iconCount} 图标 · ${namespace.aliasCount} 别名 · ${formatNumber(namespace.width)}×${formatNumber(namespace.height)}</span>
      <span class="card-meta">${escapeHtml(author)}${author && license
        ? ' · '
        : ''}${escapeHtml(license)}</span>
      <span class="card-previews">${previews}</span>
      ${tags}
    </a>`
  }

  function describeNamespace(namespace: SiteNamespace): { label: string, value: string }[] {
    const info = namespace.info
    const items: { label: string, value: string }[] = [
      { label: '图标 / 别名', value: `${namespace.iconCount} 图标 · ${namespace.aliasCount} 别名` },
      { label: '默认尺寸', value: `${formatNumber(namespace.width)}×${formatNumber(namespace.height)}` },
    ]
    const authors = formatAuthors(info)
    if (authors)
      items.push({ label: '作者', value: authors })
    const licenses = formatLicenses(info)
    if (licenses)
      items.push({ label: '许可', value: licenses })
    if (info.category)
      items.push({ label: '分类', value: info.category })
    return items
  }

  function applyPreviewSize(): void {
    dialogPreview.style.setProperty('--preview-size', formatSitePreviewSize(previewSize))
    for (const button of previewSizeControls.querySelectorAll<HTMLButtonElement>('[data-preview-size]'))
      button.setAttribute('aria-pressed', String(parseSitePreviewSize(button.getAttribute('data-preview-size')) === previewSize))
  }

  function renderDialogSemantics(semantics: GlyphSemantics | undefined): void {
    if (!semantics) {
      dialogSemantics.hidden = true
      dialogSemantics.innerHTML = ''
      return
    }
    const senseHtml = semantics.senses.map((sense) => {
      const labels = Object.values(sense.labels).map(label => label.trim()).filter(Boolean).join(' · ')
      const title = sense.description
        ? `${sense.id} — ${sense.description}`
        : sense.id
      return `<span class="semantic-chip" title="${escapeHtml(title)}">${escapeHtml(labels || sense.id)}</span>`
    }).join('')
    const meta: string[] = []
    if (semantics.roles.length > 0)
      meta.push(`<span class="semantic-meta"><span class="semantic-label">角色</span>${escapeHtml(semantics.roles.join(' / '))}</span>`)
    if (semantics.anchors.length > 0)
      meta.push(`<span class="semantic-meta"><span class="semantic-label">锚点</span>${escapeHtml(semantics.anchors.join(' / '))}</span>`)
    if (semantics.related.length > 0)
      meta.push(`<span class="semantic-meta"><span class="semantic-label">相关</span>${escapeHtml(semantics.related.join(' / '))}</span>`)
    if (!senseHtml && meta.length === 0) {
      dialogSemantics.hidden = true
      dialogSemantics.innerHTML = ''
      return
    }
    dialogSemantics.innerHTML = `${senseHtml
      ? `<div class="semantic-row"><span class="semantic-label">语义</span><div class="semantic-chips">${senseHtml}</div></div>`
      : ''}${meta.length > 0
      ? `<div class="semantic-meta-row">${meta.join('')}</div>`
      : ''}`
    dialogSemantics.hidden = false
  }

  function iconExpression(icon: SiteIcon): string {
    return icon.derived?.expression ?? icon.expression ?? icon.reference
  }

  function loadRelationEngine(prefix: string): Promise<RelationEngine | null> {
    const cached = relationEngineCache.get(prefix)
    if (cached)
      return cached
    const task = Promise.all([
      import('./relations.ts'),
      fetch(versionedAssetUrl(buildRelationAssetPath(prefix)), {
        headers: { Accept: 'application/json' },
      }),
    ]).then(async ([module, response]) => {
      if (!response.ok)
        return null
      const index = await response.json() as RelationIndex
      return module.createRelationEngine(index)
    }).catch(() => null)
    relationEngineCache.set(prefix, task)
    return task
  }

  function clearRelatedHighlight(): void {
    window.clearTimeout(relatedHoverTimer)
    relatedHoverTimer = undefined
    relatedHoverReference = null
    relatedGeneration++
    for (const tile of view.querySelectorAll<HTMLElement>('.icon-tile.is-related'))
      tile.classList.remove('is-related')
  }

  function applyRelatedHighlight(reference: string, relatedNames: ReadonlySet<string>): void {
    const source = findSiteIcon(data, reference)
    if (!source)
      return
    for (const tile of view.querySelectorAll<HTMLElement>('.icon-tile')) {
      const tileReference = tile.getAttribute('data-reference')
      if (!tileReference) {
        tile.classList.remove('is-related')
        continue
      }
      const icon = findSiteIcon(data, tileReference)
      const related = Boolean(icon
        && icon.namespace === source.namespace
        && tileReference !== reference
        && (relatedNames.has(icon.canonicalName) || relatedNames.has(icon.name)))
      tile.classList.toggle('is-related', related)
    }
  }

  function scheduleRelatedHover(reference: string | null): void {
    window.clearTimeout(relatedHoverTimer)
    if (!reference) {
      clearRelatedHighlight()
      return
    }
    const icon = findSiteIcon(data, reference)
    if (!icon || icon.source === 'local') {
      clearRelatedHighlight()
      return
    }
    const generation = ++relatedGeneration
    relatedHoverReference = reference
    for (const tile of view.querySelectorAll<HTMLElement>('.icon-tile.is-related'))
      tile.classList.remove('is-related')
    relatedHoverTimer = window.setTimeout(() => {
      void loadRelationEngine(icon.namespace).then((engine) => {
        if (generation !== relatedGeneration || relatedHoverReference !== reference || !engine)
          return
        const related = engine.findRelated(icon.reference, { limit: 20 })
        const names = new Set(related.map(item => item.name))
        applyRelatedHighlight(reference, names)
      })
    }, 90)
  }

  function renderDialogRelated(icon: SiteIcon): void {
    const generation = ++dialogRelatedGeneration
    dialogRelated.hidden = true
    dialogRelatedList.innerHTML = ''
    if (icon.source === 'local')
      return
    void loadRelationEngine(icon.namespace).then((engine) => {
      if (generation !== dialogRelatedGeneration || currentIcon !== icon || !engine)
        return
      const relatedIcons = engine.findRelated(icon.reference, { limit: 8 })
        .map(item => findSiteIcon(data, `${icon.namespace}:${item.name}`))
        .filter((item): item is SiteIcon => item !== undefined && item.reference !== icon.reference)
      if (relatedIcons.length === 0)
        return
      dialogRelatedList.innerHTML = relatedIcons.map(item => `<button type="button" class="related-icon" data-related-reference="${escapeHtml(item.reference)}" title="${escapeHtml(`${item.reference}（${formatNumber(item.width)}×${formatNumber(item.height)}）`)}">
        <span class="related-icon-preview" aria-hidden="true">${item.svg}</span>
        <span class="related-icon-name">${escapeHtml(item.name)}</span>
      </button>`).join('')
      dialogRelated.hidden = false
    })
  }

  function openIconDialog(icon: SiteIcon): void {
    currentIcon = icon
    applyPreviewSize()
    const namespace = findNamespace(data, icon.namespace)
    document.title = `${icon.name} · ${namespace?.name ?? icon.namespace} · iconsome site`
    dialogPrefix.textContent = icon.namespace
    dialogName.textContent = icon.name
    dialogPreview.innerHTML = icon.svg
    dialogReference.textContent = icon.reference
    dialogMeta.textContent = `${formatNumber(icon.width)}×${formatNumber(icon.height)}${icon.hidden ? ' · 隐藏图标' : ''}`
    if (icon.isAlias) {
      dialogAlias.textContent = `别名指向 ${icon.namespace}:${icon.canonicalName}`
      dialogAlias.hidden = false
    }
    else {
      dialogAlias.textContent = ''
      dialogAlias.hidden = true
    }
    renderDialogSemantics(icon.semantics)
    renderDialogRelated(icon)
    const expression = iconExpression(icon)
    if (icon.derived) {
      dialogExpression.textContent = icon.derived.stale
        ? `${expression}\n\n[引用已更新：请重新生成派生字]`
        : expression
      dialogExpression.hidden = false
    }
    else {
      dialogExpression.textContent = ''
      dialogExpression.hidden = true
    }
    dialogSvg.textContent = icon.svg
    const localSource = icon.source === 'local'
    if (localSource) {
      downloadSvgLink.href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(icon.svg)}`
      downloadJsonLink.hidden = true
    }
    else {
      const svgUrl = versionedAssetUrl(buildIconAssetPath(icon.namespace, icon.name))
      downloadSvgLink.href = svgUrl
      const namespaceUrl = versionedAssetUrl(buildNamespaceAssetPath(icon.namespace))
      downloadJsonLink.hidden = false
      downloadJsonLink.href = namespaceUrl
      downloadJsonLink.download = buildNamespaceDownloadName(icon.namespace)
    }
    downloadSvgLink.download = buildIconDownloadName(icon.namespace, icon.name)
    editDrawLink.hidden = !canOpenIconInDraw(icon)
    editDrawLink.href = resolveSiteAssetUrl(window.location.href, buildDrawEditorPath(icon.reference))
    useComposeLink.hidden = !canUseIconInCompose(icon)
    useComposeLink.href = resolveSiteAssetUrl(
      window.location.href,
      icon.derived
        ? buildComposeEditorPath({ expression: icon.derived.expression })
        : buildComposeEditorPath({ namespace: icon.namespace, reference: icon.reference }),
    )
    const copySvgLinkButton = dialog.querySelector<HTMLElement>('[data-action="copy-svg-link"]')
    if (copySvgLinkButton)
      copySvgLinkButton.hidden = localSource
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) {
        dialog.showModal()
        dialog.querySelector<HTMLElement>('[data-action="close-dialog"]')?.focus()
      }
    }
    else {
      dialog.setAttribute('open', '')
    }
  }

  function hideDialogElement(): void {
    if (typeof dialog.close === 'function') {
      if (dialog.open)
        dialog.close()
    }
    else if (dialog.hasAttribute('open')) {
      dialog.removeAttribute('open')
    }
  }

  function closeDialog(): void {
    hideDialogElement()
    dialogRelatedGeneration++
    currentIcon = null
    if (route.view === 'namespace' && route.icon) {
      const query = namespaceRouteQuery()
      const target = buildSiteHash({
        view: 'namespace',
        prefix: route.prefix,
        ...(Object.keys(query).length > 0
          ? { query }
          : {}),
      })
      if (window.location.hash !== target)
        window.location.hash = target
    }
  }

  function closeDialogWithoutSync(): void {
    hideDialogElement()
    dialogRelatedGeneration++
    currentIcon = null
  }

  function iconDeepLink(icon: SiteIcon): string {
    const hash = buildIconHash(icon)
    return `${window.location.origin}${window.location.pathname}${hash}`
  }

  view.addEventListener('click', (event) => {
    const target = event.target as Element | null
    const tile = target?.closest('.icon-tile')
    const reference = tile?.getAttribute('data-reference')
    if (reference) {
      const icon = findSiteIcon(data, reference)
      if (!icon)
        return
      const hash = buildIconHash(icon)
      if (window.location.hash === hash)
        openIconDialog(icon)
      else
        window.location.hash = hash
      return
    }
    const actionElement = target?.closest('[data-action]')
    const action = actionElement?.getAttribute('data-action')
    if (action === 'retry-load') {
      renderedViewKey = null
      loadingKey = null
      renderRoute()
      return
    }
    if (action === 'open-graph' || action === 'close-graph') {
      if (route.view !== 'namespace')
        return
      namespaceGraph = action === 'open-graph'
      const query: SiteRouteQuery = namespaceRouteQuery()
      if (!namespaceGraph)
        delete query.view
      const keepIcon = action === 'open-graph' && route.icon !== undefined
      const target = buildSiteHash({
        view: 'namespace',
        prefix: route.prefix,
        ...(keepIcon
          ? { icon: route.icon }
          : {}),
        ...(Object.keys(query).length > 0
          ? { query }
          : {}),
      })
      if (window.location.hash !== target)
        window.location.hash = target
      else
        renderRoute()
      return
    }
    if (action === 'export-namespace') {
      const prefix = actionElement?.getAttribute('data-prefix') ?? ''
      const record = localRecord(prefix)
      if (!record) {
        showToast('本地命名空间不存在')
        return
      }
      const blob = new Blob([
        serializeNamespaceJson(record.manifest),
      ], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${prefix}.iconify.json`
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      showToast(`已导出 ${prefix}.iconify.json`)
      return
    }
    if (action === 'copy-cli') {
      const prefix = actionElement?.getAttribute('data-prefix') ?? ''
      void copyText(`pnpm iconify import ${prefix} ./${prefix}.iconify.json --mode create`, '已复制 CLI 落库命令')
      return
    }
    if (action === 'delete-namespace') {
      const prefix = actionElement?.getAttribute('data-prefix') ?? ''
      const record = localRecord(prefix)
      const iconCount = record
        ? Object.keys(record.manifest.icons).length
        : 0
      const aliasCount = record
        ? Object.keys(record.manifest.aliases ?? {}).length
        : 0
      openConfirm({
        title: '删除本地命名空间',
        message: `将删除本地命名空间 "${prefix}"（${iconCount} 个图标、${aliasCount} 个别名），操作不可撤销。`,
        confirmLabel: '确认删除',
        danger: true,
        onConfirm: () => {
          const next = removeLocalNamespaceRecord(localRecords, prefix)
          if (commitLocalRecords(next, `已删除本地命名空间 ${prefix}`))
            window.location.hash = '#/manage'
        },
      })
      return
    }
    if (action === 'delete-entry') {
      const prefix = actionElement?.getAttribute('data-prefix') ?? ''
      const name = actionElement?.getAttribute('data-name') ?? ''
      const record = localRecord(prefix)
      if (!record)
        return
      const aliases = Object.entries(record.manifest.aliases ?? {}).filter(([, alias]) => alias.parent === name).map(([aliasName]) => aliasName)
      openConfirm({
        title: '删除条目',
        message: aliases.length > 0
          ? `将删除图标 "${name}" 及依赖别名：${aliases.join(', ')}。`
          : `将删除条目 "${name}"。`,
        confirmLabel: '确认删除',
        danger: true,
        onConfirm: () => {
          try {
            const updated = removeNamespaceEntry(record.manifest, { name, force: true })
            const next = {
              ...record,
              manifest: updated.manifest,
              updatedAt: new Date().toISOString(),
            }
            commitLocalRecords(upsertLocalNamespaceRecord(localRecords, next), `已删除条目 ${name}`)
          }
          catch (error) {
            manageError('删除条目', error)
          }
        },
      })
      return
    }
    if (action === 'toggle-hidden') {
      const prefix = actionElement?.getAttribute('data-prefix') ?? ''
      const name = actionElement?.getAttribute('data-name') ?? ''
      const record = localRecord(prefix)
      if (!record)
        return
      const manifest = record.manifest
      const current = manifest.icons[name]?.hidden === true || manifest.aliases?.[name]?.hidden === true
      try {
        const updated = updateNamespaceEntry(manifest, {
          name,
          patch: { hidden: !current },
        })
        const next = {
          ...record,
          manifest: updated.manifest,
          updatedAt: new Date().toISOString(),
        }
        commitLocalRecords(upsertLocalNamespaceRecord(localRecords, next), `已${current ? '显示' : '隐藏'} ${name}`)
      }
      catch (error) {
        manageError('切换隐藏', error)
      }
      return
    }
    if (action === 'clear-filter') {
      const scope = actionElement?.getAttribute('data-scope')
      const key = actionElement?.getAttribute('data-key')
      if (scope === 'home') {
        if (key === 'query') {
          homeQuery = ''
          const input = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
          if (input)
            input.value = ''
        }
        else if (key === 'category') {
          homeCategory = ''
        }
        else if (key === 'tag') {
          homeTag = ''
        }
        else if (key === 'palette') {
          homePalette = ''
        }
        else if (key === 'license') {
          homeLicense = ''
        }
        refreshResults()
        syncRouteQuery()
      }
      else if (scope === 'collection') {
        if (key === 'query') {
          collectionQuery = ''
          const input = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
          if (input)
            input.value = ''
        }
        else if (key === 'kind') {
          collectionKind = 'all'
        }
        else if (key === 'category') {
          collectionCategory = ''
        }
        else if (key === 'variant') {
          collectionVariant = ''
        }
        else if (key === 'tag') {
          collectionTag = ''
        }
        else if (key === 'palette') {
          collectionPalette = ''
        }
        else if (key === 'license') {
          collectionLicense = ''
        }
        refreshResults()
        syncRouteQuery()
      }
      else if (scope === 'namespace') {
        if (key === 'query') {
          namespaceQuery = ''
          const input = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
          if (input)
            input.value = ''
        }
        else if (key === 'kind') {
          namespaceKind = 'all'
        }
        else if (key === 'category') {
          namespaceCategory = ''
        }
        else if (key === 'variant') {
          namespaceVariant = ''
        }
        refreshResults()
        syncRouteQuery()
      }
      return
    }
    if (action === 'clear-home-filters') {
      homeQuery = ''
      homeCategory = ''
      homeTag = ''
      homePalette = ''
      homeLicense = ''
      const searchInput = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
      if (searchInput)
        searchInput.value = ''
      refreshResults()
      syncRouteQuery()
      return
    }
    if (action === 'clear-collection-filters') {
      if (route.view === 'namespace') {
        namespaceQuery = ''
        namespaceCategory = ''
        namespaceVariant = ''
        namespaceKind = 'all'
      }
      else {
        collectionQuery = ''
        collectionCategory = ''
        collectionVariant = ''
        collectionKind = 'all'
        collectionTag = ''
        collectionPalette = ''
        collectionLicense = ''
      }
      const searchInput = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
      if (searchInput)
        searchInput.value = ''
      refreshResults()
      syncRouteQuery()
      return
    }
    const filterScope: 'collection' | 'namespace' = route.view === 'namespace'
      ? 'namespace'
      : 'collection'
    const categoryButton = target?.closest<HTMLElement>('[data-collection-category]')
    if (categoryButton) {
      toggleCollectionFilterValue('category', categoryButton.getAttribute('data-collection-category') ?? '', filterScope)
      refreshResults()
      syncRouteQuery()
      return
    }
    const variantButton = target?.closest<HTMLElement>('[data-collection-variant]')
    if (variantButton) {
      toggleCollectionFilterValue('variant', variantButton.getAttribute('data-collection-variant') ?? '', filterScope)
      refreshResults()
      syncRouteQuery()
      return
    }
    const collectionKindButton = target?.closest<HTMLElement>('[data-collection-kind]')
    const collectionKindValue = collectionKindButton?.getAttribute('data-collection-kind')
    if (collectionKindValue === 'all' || collectionKindValue === 'icons' || collectionKindValue === 'aliases') {
      collectionKind = collectionKindValue
      refreshResults()
      syncRouteQuery()
      return
    }
    const kindButton = target?.closest<HTMLElement>('[data-kind]')
    const kind = kindButton?.getAttribute('data-kind')
    if (kind === 'all' || kind === 'icons' || kind === 'aliases') {
      namespaceKind = kind
      refreshResults()
      syncRouteQuery()
    }
  })

  view.addEventListener('submit', (event) => {
    const form = event.target as HTMLFormElement | null
    if (!form || !form.getAttribute('data-action'))
      return
    event.preventDefault()
    void handleManageSubmit(form)
  })

  view.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement | null
    if (!input || input.getAttribute('data-role') !== 'site-search')
      return
    if (route.view === 'home')
      homeQuery = input.value
    else if (route.view === 'collection')
      collectionQuery = input.value
    else if (route.view === 'namespace')
      namespaceQuery = input.value
    else
      return
    if (route.view === 'namespace' && namespaceGraph) {
      syncRouteQuery()
      const namespace = findNamespace(data, route.prefix)
      if (!namespace)
        return
      graphHandle?.updateSearch(namespaceQuery, graphSearchMatchesFor(namespace))
      window.clearTimeout(graphSearchTimer)
      if (namespaceQuery.trim() !== '') {
        graphSearchTimer = window.setTimeout(() => {
          if (route.view !== 'namespace' || !namespaceGraph || !graphHandle)
            return
          const currentInput = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
          if (!currentInput || currentInput.value.trim() === '')
            return
          const results = searchSiteIcons(data, currentInput.value, { namespace: namespace.prefix })
          const first = results.find(icon => !icon.isAlias) ?? results[0]
          if (first && graphHandle.getState().root !== first.canonicalName) {
            graphHandle.focus(first.canonicalName)
            updateGraphFocusHash(namespace.prefix, first.canonicalName)
          }
        }, 180)
      }
      return
    }
    refreshResults()
    syncRouteQuery()
  })

  view.addEventListener('change', (event) => {
    const select = event.target as HTMLSelectElement | null
    const filter = select?.getAttribute('data-filter')
    if (filter === 'home-category') {
      homeCategory = select!.value
      refreshResults()
    }
    else if (filter === 'home-tag') {
      homeTag = select!.value
      refreshResults()
    }
    else if (filter === 'home-palette') {
      homePalette = select!.value as SitePaletteFilter
      refreshResults()
    }
    else if (filter === 'home-license') {
      homeLicense = select!.value
      refreshResults()
    }
    else if (filter === 'home-sort') {
      homeSort = select!.value as SiteNamespaceSort
      refreshResults()
    }
    else if (filter === 'collection-category') {
      collectionCategory = select!.value
      refreshResults()
    }
    else if (filter === 'collection-tag') {
      collectionTag = select!.value
      refreshResults()
    }
    else if (filter === 'collection-palette') {
      collectionPalette = select!.value as SitePaletteFilter
      refreshResults()
    }
    else if (filter === 'collection-license') {
      collectionLicense = select!.value
      refreshResults()
    }
    else {
      return
    }
    syncRouteQuery()
  })

  view.addEventListener('pointerover', (event) => {
    if ((event as PointerEvent).pointerType === 'touch')
      return
    handleTooltipPointerOver(event)
    const tile = (event.target as Element | null)?.closest<HTMLElement>('.icon-tile')
    const reference = tile?.getAttribute('data-reference')
    if (reference)
      scheduleRelatedHover(reference)
  })
  view.addEventListener('pointerout', (event) => {
    if ((event as PointerEvent).pointerType === 'touch')
      return
    handleTooltipPointerOut(event)
    const tile = (event.target as Element | null)?.closest('.icon-tile')
    if (!tile)
      return
    const related = (event as PointerEvent).relatedTarget as Element | null
    if (related?.closest('.icon-tile'))
      return
    clearRelatedHighlight()
  })
  view.addEventListener('pointerleave', () => {
    hideSiteTooltip()
    clearRelatedHighlight()
  })
  view.addEventListener('focusin', (event) => {
    handleTooltipFocusIn(event)
    const tile = (event.target as Element | null)?.closest<HTMLElement>('.icon-tile')
    const reference = tile?.getAttribute('data-reference')
    if (reference)
      scheduleRelatedHover(reference)
  })
  view.addEventListener('focusout', (event) => {
    handleTooltipFocusOut(event)
    const tile = (event.target as Element | null)?.closest('.icon-tile')
    if (!tile)
      return
    const related = (event as FocusEvent).relatedTarget as Element | null
    if (related?.closest('.icon-tile'))
      return
    clearRelatedHighlight()
  })
  view.addEventListener('pointerdown', hideSiteTooltip, true)
  window.addEventListener('scroll', () => {
    hideSiteTooltip()
    clearRelatedHighlight()
  }, { passive: true })
  confirmDialog.addEventListener('click', (event) => {
    const target = event.target as Element | null
    const action = target?.closest('[data-action]')?.getAttribute('data-action')
    if (action === 'confirm-cancel' || event.target === confirmDialog)
      closeConfirm(false)
    else if (action === 'confirm-ok')
      closeConfirm(true)
  })
  confirmDialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeConfirm(false)
  })
  dialog.addEventListener('click', (event) => {
    const target = event.target as Element | null
    const relatedButton = target?.closest<HTMLElement>('[data-related-reference]')
    if (relatedButton) {
      const reference = relatedButton.getAttribute('data-related-reference') ?? ''
      const icon = findSiteIcon(data, reference)
      if (icon) {
        const hash = buildIconHash(icon)
        if (window.location.hash === hash)
          openIconDialog(icon)
        else
          window.location.hash = hash
      }
      return
    }
    const action = target?.closest('[data-action]')?.getAttribute('data-action')
    if (action === 'close-dialog') {
      closeDialog()
      return
    }
    if (action === 'copy-reference' && currentIcon) {
      void copyText(currentIcon.reference, `已复制引用 ${currentIcon.reference}`)
      return
    }
    if (action === 'copy-link' && currentIcon) {
      void copyText(iconDeepLink(currentIcon), '已复制图标链接')
      return
    }
    if (action === 'copy-expression' && currentIcon) {
      const expression = iconExpression(currentIcon)
      void copyText(expression, `已复制表达式 ${expression}`)
      return
    }
    if (action === 'copy-expression-link' && currentIcon) {
      const expression = iconExpression(currentIcon)
      const url = resolveSiteAssetUrl(window.location.href, buildComposeEditorPath({ expression }))
      void copyText(url, '已复制表达式链接')
      return
    }
    if (action === 'copy-iconify' && currentIcon) {
      void copyText(`<span class="iconify" data-icon="${currentIcon.reference}"></span>`, '已复制 Iconify 用法')
      return
    }
    if (action === 'copy-svg-link' && currentIcon) {
      const url = versionedAssetUrl(buildIconAssetPath(currentIcon.namespace, currentIcon.name))
      void copyText(url, '已复制 SVG 链接')
      return
    }
    if (action === 'copy-html' && currentIcon) {
      void copyText(buildIconifyHtmlSnippet(currentIcon), '已复制 HTML 片段')
      return
    }
    if (action === 'copy-json' && currentIcon) {
      void copyText(buildIconJsonSnippet(currentIcon), '已复制 JSON')
      return
    }
    if (action === 'copy-svg' && currentIcon) {
      void copyText(currentIcon.svg, '已复制 SVG 源码')
      return
    }
    if (action === 'copy-body' && currentIcon) {
      void copyText(currentIcon.body, '已复制 body')
      return
    }
    if (event.target === dialog)
      closeDialog()
  })

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeDialog()
  })
  themeToggle.addEventListener('click', () => {
    themePreference = nextSiteThemePreference(themePreference)
    saveSiteThemePreference(themePreference, readThemeStorage())
    applyTheme()
  })
  if (prefersDarkQuery) {
    const handleSystemThemeChange = (): void => {
      if (themePreference === 'system')
        applyTheme()
    }
    if (typeof prefersDarkQuery.addEventListener === 'function')
      prefersDarkQuery.addEventListener('change', handleSystemThemeChange)
    else if (typeof prefersDarkQuery.addListener === 'function')
      prefersDarkQuery.addListener(handleSystemThemeChange)
  }
  previewSizeControls.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLElement>('[data-preview-size]')
    if (!button)
      return
    previewSize = parseSitePreviewSize(button.getAttribute('data-preview-size'))
    saveSitePreviewSize(previewSize, readThemeStorage())
    applyPreviewSize()
  })
  window.addEventListener('hashchange', renderRoute)
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (dialog.open) {
        event.preventDefault()
        closeDialog()
      }
      return
    }
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey)
      return
    if (isEditableTarget(event.target))
      return
    const input = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
    if (!input)
      return
    event.preventDefault()
    input.focus()
    input.select()
  })
  applyTheme()
  applyPreviewSize()
  renderRoute()

  return {
    get data() { return data },
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element || typeof element.tagName !== 'string')
    return false
  const tag = element.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || element.isContentEditable
}

function queryElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element)
    throw new Error(`Missing element ${selector}`)
  return element
}

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text)
      return
    }
    catch {
      // Fall through to the textarea fallback below.
    }
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.append(textarea)
  textarea.select()
  const succeeded = document.execCommand('copy')
  textarea.remove()
  if (!succeeded)
    throw new Error('当前浏览器不支持复制到剪贴板')
}

function formatAuthors(info: PreviewNamespace['info']): string {
  const authors = Array.isArray(info.author)
    ? info.author
    : info.author
      ? [info.author]
      : []
  return authors.map(author => author.name).filter(Boolean).join(', ')
}

function formatLicenses(info: PreviewNamespace['info']): string {
  const licenses = Array.isArray(info.license)
    ? info.license
    : info.license
      ? [info.license]
      : []
  return licenses.map(license => license.spdx ?? license.title).filter(Boolean).join(', ')
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatNumber(value: number): string {
  const normalized = Object.is(value, -0)
    ? 0
    : value
  return String(Number(normalized.toFixed(4)))
}
