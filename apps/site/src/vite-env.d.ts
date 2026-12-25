/// <reference types="vite/client" />

declare module 'virtual:iconsome-preview' {
  import type { PreviewNamespace } from '@iconsome/iconify'

  const previews: PreviewNamespace[]
  export default previews
}
