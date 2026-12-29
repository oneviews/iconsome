import { mountDrawApp } from './app.ts'
import '@iconsome/ui/styles.css'
import './styles.css'

const root = document.querySelector<HTMLElement>('#app')
if (!root)
  throw new Error('Missing #app root element')
mountDrawApp(root)
