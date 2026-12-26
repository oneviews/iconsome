import previews, { derived as builtDerived, lexicons } from 'virtual:iconsome-preview'
import { mountSiteApp } from './app.ts'
import { loadLocalDerived } from './local-derived.ts'
import './styles.css'

const root = document.querySelector<HTMLElement>('#app')
if (!root)
  throw new Error('Missing #app root element')

function readStorage(): Storage | null {
  try {
    return window.localStorage
  }
  catch {
    return null
  }
}

const localDerived = loadLocalDerived(readStorage())
mountSiteApp(root, {
  namespaces: [
    ...previews,
    ...localDerived.previews,
  ],
  lexicons: [
    ...lexicons,
    ...localDerived.lexicons,
  ],
  derived: {
    ...builtDerived,
    ...localDerived.derived,
  },
})
