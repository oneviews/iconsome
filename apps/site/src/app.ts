import type { PreviewNamespace } from '@iconsome/iconify'
import type { GlyphSemantics, NamespaceLexicon } from '@iconsome/lexicon'
import type { SiteRoute, SiteRouteQuery } from './routes.ts'
import type { SiteData, SiteDerivedGlyph, SiteIcon, SiteIconKind, SiteNamespace, SiteNamespaceSort, SiteNamespaceSource, SitePaletteFilter } from './site-data.ts'
import { applySiteThemeToDocument, mountWorkbenchNav } from '@iconsome/ui'
import {
  buildComposeEditorPath,
  buildDrawEditorPath,
  buildIconAssetPath,
  buildIconDownloadName,
  buildNamespaceAssetPath,
  buildNamespaceDownloadName,
  resolveSiteAssetUrl,
} from './assets.ts'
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
  namespaces: PreviewNamespace[]
  lexicons?: readonly NamespaceLexicon[]
  derived?: Readonly<Record<string, SiteDerivedGlyph>>
  sources?: Readonly<Record<string, SiteNamespaceSource>>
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
  <div class="toast" data-role="toast" role="status" hidden></div>
</div>
`

export function mountSiteApp(root: HTMLElement, options: SiteAppOptions): SiteAppHandle {
  root.innerHTML = SHELL_HTML

  const data = buildSiteData(options.namespaces, options.lexicons ?? [], options.derived ?? {}, { sources: options.sources })
  const view = queryElement<HTMLElement>(root, '[data-role="view"]')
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
  const dialogExpression = queryElement<HTMLElement>(root, '[data-role="dialog-expression"]')
  const dialogSvg = queryElement<HTMLElement>(root, '[data-role="dialog-svg"]')
  const downloadSvgLink = queryElement<HTMLAnchorElement>(root, '[data-role="download-svg"]')
  const downloadJsonLink = queryElement<HTMLAnchorElement>(root, '[data-role="download-json"]')
  const editDrawLink = queryElement<HTMLAnchorElement>(root, '[data-role="edit-draw"]')
  const useComposeLink = queryElement<HTMLAnchorElement>(root, '[data-role="use-compose"]')
  const toast = queryElement<HTMLElement>(root, '[data-role="toast"]')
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
  let collectionTag = ''
  let collectionPalette: SitePaletteFilter = ''
  let collectionLicense = ''
  let collectionKind: SiteIconKind = 'all'
  let namespaceQuery = ''
  let namespaceKind: SiteIconKind = 'all'
  let currentIcon: SiteIcon | null = null
  let toastTimer: number | undefined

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
  }

  function querySignature(query: SiteRouteQuery | undefined): string {
    if (!query)
      return ''
    return JSON.stringify([
      query.s ?? '',
      query.kind ?? '',
      query.category ?? '',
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
    return `namespace:${next.prefix}:${querySignature(next.query)}`
  }

  function applyRouteQuery(next: SiteRoute): void {
    const query = next.query ?? {}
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
      collectionTag = query.tag ?? ''
      collectionPalette = (query.palette ?? '') as SitePaletteFilter
      collectionLicense = query.license ?? ''
      collectionKind = query.kind ?? 'all'
    }
    else {
      namespaceQuery = query.s ?? ''
      namespaceKind = query.kind ?? 'all'
    }
  }

  function currentQuery(): SiteRouteQuery {
    const query: SiteRouteQuery = {}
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
    }
    return query
  }

  function routeWithQuery(query: SiteRouteQuery): SiteRoute {
    const hasQuery = Object.keys(query).length > 0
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
    return query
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

  function renderRoute(): void {
    const next = parseSiteHash(window.location.hash)
    const nextKey = viewKey(next)
    const sameView = nextKey === renderedViewKey
    route = next
    applyRouteQuery(next)
    updateNavState()
    if (route.view === 'collection') {
      if (!sameView) {
        renderedViewKey = 'collection'
        renderCollectionView()
      }
      document.title = '全部图标 · iconsome site'
      closeDialogWithoutSync()
    }
    else if (route.view === 'namespace') {
      const namespace = findNamespace(data, route.prefix)
      if (namespace) {
        if (!sameView) {
          renderedViewKey = nextKey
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
      <p class="hero-lead">浏览 iconsome 的 Iconify 命名空间与图标，支持搜索、预览，并复制 <code>prefix:name</code> 引用或 SVG 源码。</p>
      ${renderEditorEntries()}
      <div class="stats">
        <span class="stat"><strong>${data.namespaces.length}</strong> 个命名空间</span>
        <span class="stat"><strong>${data.iconCount}</strong> 个图标</span>
        <span class="stat"><strong>${data.aliasCount}</strong> 个别名</span>
      </div>
      <div class="search-box">
        <input type="search" data-role="site-search" value="${escapeHtml(homeQuery)}" placeholder="搜索全部图标（名称 / 别名 / 分类 / 标签；支持 -排除与 \"短语\"）" aria-label="搜索全部图标" autocomplete="off" />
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
    container.innerHTML = `<div class="results-meta" data-role="results-meta" role="status" aria-live="polite">找到 ${results.length} 个图标${details
      ? ` · ${escapeHtml(details)}`
      : ''}</div>${renderIconGrid(results, true)}`
  }

  function renderCollectionFilters(): string {
    const categories = listSiteCategories(data)
    const tags = listSiteTags(data)
    const licenses = listSiteLicenses(data)
    const active = collectionFiltersActive()
    return `<div class="filter-bar" data-role="collection-filters">
      <label class="filter-field">
        <span>分类</span>
        <select data-filter="collection-category" aria-label="按分类筛选全部图标">
          <option value="">全部分类</option>
          ${categories.map(category => `<option value="${escapeHtml(category)}"${category === collectionCategory
            ? ' selected'
            : ''}>${escapeHtml(category)}</option>`).join('')}
        </select>
      </label>
      <label class="filter-field">
        <span>标签</span>
        <select data-filter="collection-tag" aria-label="按标签筛选全部图标">
          <option value="">全部标签</option>
          ${tags.map(tag => `<option value="${escapeHtml(tag)}"${tag === collectionTag
            ? ' selected'
            : ''}>${escapeHtml(tag)}</option>`).join('')}
        </select>
      </label>
      <label class="filter-field">
        <span>色彩</span>
        <select data-filter="collection-palette" aria-label="按 palette 筛选全部图标">${renderPaletteOptions(collectionPalette)}</select>
      </label>
      <label class="filter-field">
        <span>许可</span>
        <select data-filter="collection-license" aria-label="按许可筛选全部图标">
          <option value="">全部许可</option>
          ${licenses.map(license => `<option value="${escapeHtml(license)}"${license === collectionLicense
            ? ' selected'
            : ''}>${escapeHtml(license)}</option>`).join('')}
        </select>
      </label>
      <button type="button" class="mini-button" data-action="clear-collection-filters"${active
        ? ''
        : ' disabled'}>清除筛选</button>
    </div>`
  }

  function collectionFiltersActive(): boolean {
    return collectionQuery.trim() !== '' || collectionCategory !== '' || collectionTag !== '' || collectionPalette !== '' || collectionLicense !== ''
  }

  function renderCollectionView(): void {
    if (data.namespaces.length === 0) {
      view.innerHTML = `<section class="hero">
        <nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
        <h1>全部图标</h1>
        <p class="empty-hint">还没有可浏览的图标。</p>
      </section>`
      return
    }
    view.innerHTML = `<section class="hero">
      <nav class="breadcrumb"><a href="#/">← 所有命名空间</a></nav>
      <h1>全部图标</h1>
      <p class="hero-lead">浏览全部命名空间的图标与别名，可按分类/标签筛选或输入关键词搜索。</p>
      <div class="search-box">
        <input type="search" data-role="site-search" value="${escapeHtml(collectionQuery)}" placeholder="搜索全部图标（名称 / 别名 / prefix / 分类 / 标签；支持 -排除与 \"短语\"）" aria-label="搜索全部图标" autocomplete="off" />
      </div>
      ${renderCollectionFilters()}
      <div class="collection-toolbar" data-role="collection-kind-filters" role="group" aria-label="图标类型筛选">
        <button type="button" class="filter-chip" data-collection-kind="all" aria-pressed="false">全部</button>
        <button type="button" class="filter-chip" data-collection-kind="icons" aria-pressed="false">图标</button>
        <button type="button" class="filter-chip" data-collection-kind="aliases" aria-pressed="false">别名</button>
      </div>
    </section>
    <div class="results-meta" data-role="results-meta" role="status" aria-live="polite"></div>
    <div data-role="collection-results"></div>`
    refreshCollectionResults()
  }

  function refreshCollectionResults(): void {
    const clearButton = view.querySelector<HTMLButtonElement>('[data-action="clear-collection-filters"]')
    if (clearButton)
      clearButton.disabled = !collectionFiltersActive()
    const categorySelect = view.querySelector<HTMLSelectElement>('[data-filter="collection-category"]')
    if (categorySelect && categorySelect.value !== collectionCategory)
      categorySelect.value = collectionCategory
    const tagSelect = view.querySelector<HTMLSelectElement>('[data-filter="collection-tag"]')
    if (tagSelect && tagSelect.value !== collectionTag)
      tagSelect.value = collectionTag
    const paletteSelect = view.querySelector<HTMLSelectElement>('[data-filter="collection-palette"]')
    if (paletteSelect && paletteSelect.value !== collectionPalette)
      paletteSelect.value = collectionPalette
    const licenseSelect = view.querySelector<HTMLSelectElement>('[data-filter="collection-license"]')
    if (licenseSelect && licenseSelect.value !== collectionLicense)
      licenseSelect.value = collectionLicense

    const allFiltered = searchSiteIcons(data, collectionQuery, {
      category: collectionCategory || undefined,
      tag: collectionTag || undefined,
      palette: collectionPalette || undefined,
      license: collectionLicense || undefined,
    })
    const iconCount = allFiltered.filter(icon => !icon.isAlias).length
    const aliasCount = allFiltered.length - iconCount
    const results = collectionKind === 'all'
      ? allFiltered
      : allFiltered.filter(icon => collectionKind === 'aliases'
          ? icon.isAlias
          : !icon.isAlias)

    const kindCounts: Record<SiteIconKind, number> = {
      all: allFiltered.length,
      icons: iconCount,
      aliases: aliasCount,
    }
    for (const button of view.querySelectorAll<HTMLButtonElement>('[data-collection-kind]')) {
      const kind = button.getAttribute('data-collection-kind')
      if (kind !== 'all' && kind !== 'icons' && kind !== 'aliases')
        continue
      const labels: Record<SiteIconKind, string> = {
        all: '全部',
        icons: '图标',
        aliases: '别名',
      }
      button.textContent = `${labels[kind]} (${kindCounts[kind]})`
      button.setAttribute('aria-pressed', String(kind === collectionKind))
    }

    const meta = view.querySelector<HTMLElement>('[data-role="results-meta"]')
    if (meta) {
      const active = collectionFiltersActive() || collectionKind !== 'all'
      const total = iconCount + aliasCount
      meta.textContent = active
        ? `匹配 ${results.length} / ${total} 个图标（${iconCount} 图标 + ${aliasCount} 别名）`
        : `共 ${data.iconCount + data.aliasCount} 个条目（${data.iconCount} 图标 + ${data.aliasCount} 别名 · ${data.namespaces.length} 个命名空间）`
    }
    const container = view.querySelector<HTMLElement>('[data-role="collection-results"]')
    if (container)
      container.innerHTML = renderIconGrid(results, true)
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
        <input type="search" data-role="site-search" value="${escapeHtml(namespaceQuery)}" placeholder="在 ${escapeHtml(namespace.prefix)} 中搜索（名称 / 别名 / 标签）" aria-label="在命名空间中搜索图标" autocomplete="off" />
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
    if (route.view === 'home') {
      renderHomeContent()
      return
    }
    if (route.view === 'collection') {
      refreshCollectionResults()
      return
    }
    const namespace = findNamespace(data, route.prefix)
    if (!namespace)
      return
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

  function renderIconGrid(icons: SiteIcon[], showNamespace: boolean): string {
    if (icons.length === 0)
      return '<p class="empty-hint">没有匹配的图标</p>'
    return `<div class="icon-grid">${icons.map(icon => renderIconTile(icon, showNamespace)).join('')}</div>`
  }

  function renderIconTile(icon: SiteIcon, showNamespace: boolean): string {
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
      const svgUrl = resolveSiteAssetUrl(window.location.href, buildIconAssetPath(icon.namespace, icon.name))
      downloadSvgLink.href = svgUrl
      const namespaceUrl = resolveSiteAssetUrl(window.location.href, buildNamespaceAssetPath(icon.namespace))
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
    const action = target?.closest('[data-action]')?.getAttribute('data-action')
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
      collectionQuery = ''
      collectionCategory = ''
      collectionTag = ''
      collectionPalette = ''
      collectionLicense = ''
      const searchInput = view.querySelector<HTMLInputElement>('[data-role="site-search"]')
      if (searchInput)
        searchInput.value = ''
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

  view.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement | null
    if (!input || input.getAttribute('data-role') !== 'site-search')
      return
    if (route.view === 'home')
      homeQuery = input.value
    else if (route.view === 'collection')
      collectionQuery = input.value
    else
      namespaceQuery = input.value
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

  dialog.addEventListener('click', (event) => {
    const target = event.target as Element | null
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
      const url = resolveSiteAssetUrl(window.location.href, buildIconAssetPath(currentIcon.namespace, currentIcon.name))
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

  return { data }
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
