/// <reference types="vite/client" />

declare module 'virtual:iconsome-preview' {
  import type { PreviewNamespace } from '@iconsome/iconify'
  import type { NamespaceLexicon } from '@iconsome/lexicon'
  import type { SiteDerivedGlyph } from './site-data.ts'

  export const previews: PreviewNamespace[]
  export const lexicons: NamespaceLexicon[]
  export const derived: Record<string, SiteDerivedGlyph>
  export default previews
}
