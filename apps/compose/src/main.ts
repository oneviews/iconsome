import lexicons from 'virtual:iconsome-lexicon'
import namespaces from 'virtual:iconsome-sets'
import { mountComposeApp } from './app.ts'
import '@iconsome/ui/styles.css'
import './styles.css'

const root = document.querySelector<HTMLElement>('#app')
if (!root)
  throw new Error('Missing #app root element')

mountComposeApp(root, { namespaces, lexicons })
