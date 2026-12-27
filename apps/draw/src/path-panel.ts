import type { PathCommand } from '@iconsome/svg'
import { deletePathNode, findInsertableSegment, getPathAnchorNodes } from './path-edit.ts'

export interface PathEditorPanelOptions {
  commands: PathCommand[]
  activeNodeIndex: number | null
  tolerance: number
  onInsertNode: () => void
  onDeleteNode: () => void
  onSimplify: () => void
  onToleranceInput: (input: HTMLInputElement, isBlur: boolean) => void
}

/** Renders the path node editor panel for the active single `<path>` selection. */
export function renderPathEditorPanel(container: HTMLElement, options: PathEditorPanelOptions): void {
  container.replaceChildren()
  const { commands, activeNodeIndex } = options
  const nodes = getPathAnchorNodes(commands)
  const activePosition = activeNodeIndex === null
    ? -1
    : nodes.findIndex(node => node.commandIndex === activeNodeIndex)

  const info = document.createElement('p')
  info.className = 'path-info'
  info.textContent = activePosition >= 0
    ? `共 ${nodes.length} 个节点 · 当前节点 ${activePosition + 1}`
    : `共 ${nodes.length} 个节点`
  container.append(info)

  const actions = document.createElement('div')
  actions.className = 'path-actions'

  const addButton = document.createElement('button')
  addButton.type = 'button'
  addButton.className = 'tool-button compact'
  addButton.textContent = '添加节点'
  addButton.title = '在当前节点后的线段中点插入节点'
  addButton.disabled = findInsertableSegment(commands, activeNodeIndex) === null
  addButton.addEventListener('click', options.onInsertNode)
  actions.append(addButton)

  const deleteButton = document.createElement('button')
  deleteButton.type = 'button'
  deleteButton.className = 'tool-button compact'
  deleteButton.textContent = '删除节点'
  deleteButton.title = '删除当前选中的节点（Delete / Backspace）'
  deleteButton.disabled = activeNodeIndex === null || deletePathNode(commands, activeNodeIndex) === null
  deleteButton.addEventListener('click', options.onDeleteNode)
  actions.append(deleteButton)

  const simplifyButton = document.createElement('button')
  simplifyButton.type = 'button'
  simplifyButton.className = 'tool-button compact'
  simplifyButton.textContent = '简化路径'
  simplifyButton.title = '按容差将路径简化为折线'
  simplifyButton.addEventListener('click', options.onSimplify)
  actions.append(simplifyButton)

  container.append(actions)

  const toleranceField = document.createElement('label')
  toleranceField.className = 'tolerance-field'
  const toleranceLabel = document.createElement('span')
  toleranceLabel.textContent = '简化容差'
  const toleranceInput = document.createElement('input')
  toleranceInput.type = 'text'
  toleranceInput.inputMode = 'decimal'
  toleranceInput.className = 'prop-input'
  toleranceInput.value = String(options.tolerance)
  toleranceInput.setAttribute('data-role', 'path-tolerance')
  toleranceInput.addEventListener('input', () => options.onToleranceInput(toleranceInput, false))
  toleranceInput.addEventListener('blur', () => options.onToleranceInput(toleranceInput, true))
  toleranceField.append(toleranceLabel, toleranceInput)
  container.append(toleranceField)

  const errorEl = document.createElement('span')
  errorEl.className = 'prop-error'
  errorEl.dataset.role = 'path-error'
  errorEl.hidden = true
  container.append(errorEl)

  const hint = document.createElement('p')
  hint.className = 'path-hint'
  hint.textContent = '拖拽圆点移动节点，拖拽方块调整曲线控制点；点击节点后可用 Delete 删除。'
  container.append(hint)
}

export function setPathEditorError(container: HTMLElement, message: string | null): void {
  const errorEl = container.querySelector<HTMLElement>('[data-role="path-error"]')
  if (!errorEl)
    return
  if (message === null) {
    errorEl.hidden = true
    errorEl.textContent = ''
    return
  }
  errorEl.hidden = false
  errorEl.textContent = message
}
