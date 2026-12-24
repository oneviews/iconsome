import { mountDrawApp } from './app.ts'
import './styles.css'

const root = document.querySelector<HTMLElement>('#app')
if (!root)
  throw new Error('Missing #app root element')
mountDrawApp(root)
