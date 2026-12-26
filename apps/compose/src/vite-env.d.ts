/// <reference types="vite/client" />

declare module 'virtual:iconsome-sets' {
  import type { IconifyJSON } from '@iconsome/iconify/schema'

  const namespaces: IconifyJSON[]
  export default namespaces
}

declare module 'virtual:iconsome-lexicon' {
  import type { NamespaceLexicon } from '@iconsome/lexicon'

  const lexicons: NamespaceLexicon[]
  export default lexicons
}
