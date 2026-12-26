import previews, { lexicons } from 'virtual:iconsome-preview'
import { mountSiteApp } from './app.ts'
import './styles.css'

const root = document.querySelector<HTMLElement>('#app')
if (!root)
  throw new Error('Missing #app root element')

mountSiteApp(root, { namespaces: previews, lexicons })
