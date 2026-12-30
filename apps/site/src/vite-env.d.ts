/// <reference types="vite/client" />

declare module 'virtual:iconsome-preview' {
  import type { NamespaceLexicon } from '@iconsome/lexicon'
  import type { SiteDerivedGlyph, SitePreviewNamespace } from './site-data.ts'

  export const previews: SitePreviewNamespace[]
  export const lexicons: NamespaceLexicon[]
  export const derived: Record<string, SiteDerivedGlyph>
  export const assetVersions: Record<string, string>
  export default previews
}
