/// <reference types="vite/client" />

declare module 'virtual:iconsome-preview' {
  import type { PreviewNamespace } from '@iconsome/iconify'
  import type { NamespaceLexicon } from '@iconsome/lexicon'

  export const previews: PreviewNamespace[]
  export const lexicons: NamespaceLexicon[]
  export default previews
}
