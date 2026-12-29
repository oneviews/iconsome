/// <reference types="vite/client" />

declare module 'virtual:iconsome-sets' {
  interface NamespaceAsset {
    prefix: string
    url: string
  }

  const assets: NamespaceAsset[]
  export default assets
}

declare module 'virtual:iconsome-lexicon' {
  import type { NamespaceLexicon } from '@iconsome/lexicon'

  const lexicons: NamespaceLexicon[]
  export default lexicons
}
