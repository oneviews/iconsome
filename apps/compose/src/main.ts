import type { IconifyJSON } from '@iconsome/iconify/schema'
import lexicons from 'virtual:iconsome-lexicon'
import namespaceAssets from 'virtual:iconsome-sets'
import { mountComposeApp } from './app.ts'
import '@iconsome/ui/styles.css'
import './styles.css'

const root = document.querySelector<HTMLElement>('#app')

function renderLoading(rootElement: HTMLElement): void {
  rootElement.innerHTML = `<div class="compose-app compose-boot"><div class="ui-empty" role="status" aria-live="polite"><strong>正在加载图标库…</strong><span>首次加载后浏览器会缓存图标数据，请稍候。</span></div></div>`
}

function renderLoadError(rootElement: HTMLElement, error: unknown): void {
  const message = error instanceof Error
    ? error.message
    : String(error)
  rootElement.innerHTML = `<div class="compose-app compose-boot"><div class="ui-empty" role="alert"><strong>图标库加载失败</strong><span data-role="boot-error"></span><button type="button" class="ui-button" data-action="retry-boot">重试</button></div></div>`
  const messageElement = rootElement.querySelector<HTMLElement>('[data-role="boot-error"]')
  if (messageElement)
    messageElement.textContent = message
  rootElement.querySelector<HTMLButtonElement>('[data-action="retry-boot"]')?.addEventListener('click', () => {
    void boot()
  })
}

async function boot(): Promise<void> {
  if (!root)
    return
  renderLoading(root)
  try {
    const namespaces = await Promise.all(namespaceAssets.map(async (asset) => {
      const response = await fetch(new URL(asset.url, document.baseURI), {
        headers: { Accept: 'application/json' },
      })
      if (!response.ok)
        throw new Error(`加载命名空间 ${asset.prefix} 失败（HTTP ${response.status}）`)
      return await response.json() as IconifyJSON
    }))
    mountComposeApp(root, { namespaces, lexicons })
  }
  catch (error) {
    renderLoadError(root, error)
  }
}

void boot()
