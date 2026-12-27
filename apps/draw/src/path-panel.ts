import type { ArcParametersUpdate, NodeAlignMode, PathCommand } from '@iconsome/svg'
import { parsePathStructure } from '@iconsome/svg'
import { findInsertableSegment, getPathAnchorNodes } from './path-edit.ts'

export type PathSimplifyMode = 'polyline' | 'curves'

export interface PathEditorPanelOptions {
  commands: PathCommand[]
  selectedNodeIndices: number[]
  activeNodeIndex: number | null
  tolerance: number
  simplifyMode: PathSimplifyMode
  onInsertNode: () => void
  onDeleteNode: () => void
  onSelectAllNodes: () => void
  onAlignNodes: (mode: NodeAlignMode) => void
  onSmoothNode: () => void
  onCornerNode: () => void
  onSegmentToCurve: () => void
  onSegmentToLine: () => void
  onArcToCurves: () => void
  onArcChange: (update: ArcParametersUpdate) => void
  onCloseSubpath: () => void
  onOpenSubpath: () => void
  onReverseSubpath: () => void
  onSplitNode: () => void
  onJoinNodes: () => void
  onDuplicateSubpath: () => void
  onDeleteSubpath: () => void
  onSimplify: () => void
  onTidy: () => void
  onToleranceInput: (input: HTMLInputElement, isBlur: boolean) => void
  onSimplifyModeChange: (mode: PathSimplifyMode) => void
}

/** Renders the path node editor panel for the active single `<path>` selection. */
export function renderPathEditorPanel(container: HTMLElement, options: PathEditorPanelOptions): void {
  container.replaceChildren()
  const { commands, activeNodeIndex, selectedNodeIndices } = options
  const nodes = getPathAnchorNodes(commands)
  const structure = parsePathStructure(commands)
  const selected = new Set(selectedNodeIndices)
  const activePosition = activeNodeIndex === null
    ? -1
    : nodes.findIndex(node => node.commandIndex === activeNodeIndex)
  const activeNode = activeNodeIndex === null
    ? undefined
    : structure.nodes.find(node => node.commandIndex === activeNodeIndex)
  const subpath = activeNode
    ? structure.subpaths[activeNode.subpathIndex]
    : undefined
  const activeCommand = activeNodeIndex === null
    ? undefined
    : commands[activeNodeIndex]
  const isArc = activeCommand?.type === 'A'
  const canConvertSegment = activeCommand !== undefined && activeCommand.type !== 'M' && activeCommand.type !== 'Z'

  const info = document.createElement('p')
  info.className = 'path-info'
  const parts = [`共 ${nodes.length} 个节点`]
  if (selected.size > 0)
    parts.push(`已选 ${selected.size} 个`)
  if (activePosition >= 0)
    parts.push(`当前节点 ${activePosition + 1}`)
  info.textContent = parts.join(' · ')
  container.append(info)

  container.append(createPathGroup('节点', [
    makeButton('全选节点', '选择全部锚点（Ctrl/Cmd+A）', false, options.onSelectAllNodes),
    makeButton('删除节点', '删除选中节点（Delete / Backspace）', selected.size === 0, options.onDeleteNode),
    makeButton('添加节点', '在当前节点后的线段中点插入节点', findInsertableSegment(commands, activeNodeIndex) === null, options.onInsertNode),
    makeButton('平滑', '将选中节点转为平滑节点（双击节点切换）', activeNodeIndex === null, options.onSmoothNode),
    makeButton('角点', '将选中节点转为角点', activeNodeIndex === null, options.onCornerNode),
    makeButton('横向对齐', '所选节点对齐到同一 Y 坐标', selected.size < 2, () => options.onAlignNodes('middle')),
    makeButton('纵向对齐', '所选节点对齐到同一 X 坐标', selected.size < 2, () => options.onAlignNodes('center-x')),
  ]))

  container.append(createPathGroup('线段', [
    makeButton('转曲线', '将当前线段转为三次贝塞尔曲线', !canConvertSegment, options.onSegmentToCurve),
    makeButton('转直线', '将当前线段转为直线', !canConvertSegment, options.onSegmentToLine),
    makeButton('弧转曲线', '将当前圆弧转为三次贝塞尔曲线', !isArc, options.onArcToCurves),
  ]))

  if (isArc && activeCommand.type === 'A') {
    container.append(renderArcForm(activeCommand, options.onArcChange))
  }

  container.append(createPathGroup('子路径', [
    makeButton('闭合', '为当前子路径添加 Z', subpath === undefined || subpath.closed, options.onCloseSubpath),
    makeButton('断开', '移除当前子路径的 Z', subpath === undefined || !subpath.closed, options.onOpenSubpath),
    makeButton('反转方向', '反转当前子路径绘制方向', subpath === undefined, options.onReverseSubpath),
    makeButton('拆分节点', '在选中节点拆分当前子路径', activeNodeIndex === null, options.onSplitNode),
    makeButton('连接节点', '连接选中的两个端点节点', selected.size !== 2, options.onJoinNodes),
    makeButton('复制子路径', '复制当前子路径并追加到末尾', subpath === undefined, options.onDuplicateSubpath),
    makeButton('删除子路径', '删除当前子路径（至少保留一个）', subpath === undefined || structure.subpaths.length <= 1, options.onDeleteSubpath),
  ]))

  const simplifyGroup = document.createElement('div')
  simplifyGroup.className = 'path-group'
  const simplifyLabel = document.createElement('span')
  simplifyLabel.className = 'path-group-label'
  simplifyLabel.textContent = '简化与整理'
  simplifyGroup.append(simplifyLabel)
  const simplifyRow = document.createElement('div')
  simplifyRow.className = 'path-actions'
  const modeSelect = document.createElement('select')
  modeSelect.className = 'prop-input path-mode-select'
  modeSelect.setAttribute('aria-label', '简化模式')
  modeSelect.setAttribute('data-role', 'path-simplify-mode')
  for (const [value, label] of [
    ['polyline', '折线简化'],
    ['curves', '曲线拟合'],
  ] as const) {
    const option = document.createElement('option')
    option.value = value
    option.textContent = label
    modeSelect.append(option)
  }
  modeSelect.value = options.simplifyMode
  modeSelect.addEventListener('change', () => options.onSimplifyModeChange(modeSelect.value as PathSimplifyMode))
  simplifyRow.append(modeSelect)
  simplifyRow.append(makeButton('简化路径', '按容差简化当前路径', false, options.onSimplify))
  simplifyRow.append(makeButton('整理路径', '去除重复/共线点并生成 H/V 简写', false, options.onTidy))
  const toleranceField = document.createElement('label')
  toleranceField.className = 'tolerance-field'
  const toleranceLabel = document.createElement('span')
  toleranceLabel.textContent = '容差'
  const toleranceInput = document.createElement('input')
  toleranceInput.type = 'text'
  toleranceInput.inputMode = 'decimal'
  toleranceInput.className = 'prop-input'
  toleranceInput.value = String(options.tolerance)
  toleranceInput.setAttribute('data-role', 'path-tolerance')
  toleranceInput.addEventListener('input', () => options.onToleranceInput(toleranceInput, false))
  toleranceInput.addEventListener('blur', () => options.onToleranceInput(toleranceInput, true))
  toleranceField.append(toleranceLabel, toleranceInput)
  simplifyRow.append(toleranceField)
  simplifyGroup.append(simplifyRow)
  container.append(simplifyGroup)

  const errorEl = document.createElement('span')
  errorEl.className = 'prop-error'
  errorEl.dataset.role = 'path-error'
  errorEl.hidden = true
  container.append(errorEl)

  const hint = document.createElement('p')
  hint.className = 'path-hint'
  hint.textContent = '拖拽圆点移动节点（Shift 框选多个、Tab 切换、Alt 关闭吸附），拖拽方块调整曲线控制点（Alt 断开镜像），双击节点切换平滑/角点，双击线段插入节点。'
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

function createPathGroup(labelText: string, buttons: HTMLButtonElement[]): HTMLElement {
  const group = document.createElement('div')
  group.className = 'path-group'
  const label = document.createElement('span')
  label.className = 'path-group-label'
  label.textContent = labelText
  const row = document.createElement('div')
  row.className = 'path-actions'
  row.append(...buttons)
  group.append(label, row)
  return group
}

function makeButton(text: string, title: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'tool-button compact'
  button.textContent = text
  button.title = title
  button.disabled = disabled
  button.addEventListener('click', onClick)
  return button
}

function renderArcForm(
  command: Extract<PathCommand, { type: 'A' }>,
  onChange: (update: ArcParametersUpdate) => void,
): HTMLElement {
  const group = document.createElement('div')
  group.className = 'path-group path-arc-form'
  const label = document.createElement('span')
  label.className = 'path-group-label'
  label.textContent = '圆弧参数'
  group.append(label)
  const fields = document.createElement('div')
  fields.className = 'path-actions'

  const numeric = document.createElement('label')
  numeric.className = 'arc-field'
  numeric.append('rx')
  const rxInput = document.createElement('input')
  rxInput.type = 'text'
  rxInput.inputMode = 'decimal'
  rxInput.className = 'prop-input'
  rxInput.value = String(roundValue(command.rx))
  rxInput.setAttribute('data-arc-field', 'rx')
  numeric.append(rxInput)
  fields.append(numeric)

  const ryLabel = document.createElement('label')
  ryLabel.className = 'arc-field'
  ryLabel.append('ry')
  const ryInput = document.createElement('input')
  ryInput.type = 'text'
  ryInput.inputMode = 'decimal'
  ryInput.className = 'prop-input'
  ryInput.value = String(roundValue(command.ry))
  ryInput.setAttribute('data-arc-field', 'ry')
  ryLabel.append(ryInput)
  fields.append(ryLabel)

  const rotationLabel = document.createElement('label')
  rotationLabel.className = 'arc-field'
  rotationLabel.append('rotation')
  const rotationInput = document.createElement('input')
  rotationInput.type = 'text'
  rotationInput.inputMode = 'decimal'
  rotationInput.className = 'prop-input'
  rotationInput.value = String(roundValue(command.rotation))
  rotationInput.setAttribute('data-arc-field', 'rotation')
  rotationLabel.append(rotationInput)
  fields.append(rotationLabel)

  const largeArcLabel = document.createElement('label')
  largeArcLabel.className = 'arc-field'
  largeArcLabel.append('largeArc')
  const largeArcSelect = document.createElement('select')
  largeArcSelect.className = 'prop-input'
  largeArcSelect.setAttribute('data-arc-field', 'largeArc')
  for (const value of ['false', 'true']) {
    const option = document.createElement('option')
    option.value = value
    option.textContent = value
    largeArcSelect.append(option)
  }
  largeArcSelect.value = String(command.largeArc)
  largeArcLabel.append(largeArcSelect)
  fields.append(largeArcLabel)

  const sweepLabel = document.createElement('label')
  sweepLabel.className = 'arc-field'
  sweepLabel.append('sweep')
  const sweepSelect = document.createElement('select')
  sweepSelect.className = 'prop-input'
  sweepSelect.setAttribute('data-arc-field', 'sweep')
  for (const value of ['false', 'true']) {
    const option = document.createElement('option')
    option.value = value
    option.textContent = value
    sweepSelect.append(option)
  }
  sweepSelect.value = String(command.sweep)
  sweepLabel.append(sweepSelect)
  fields.append(sweepLabel)

  const commit = (): void => {
    const rx = Number(rxInput.value)
    const ry = Number(ryInput.value)
    const rotation = Number(rotationInput.value)
    onChange({
      rx,
      ry,
      rotation,
      largeArc: largeArcSelect.value === 'true',
      sweep: sweepSelect.value === 'true',
    })
  }
  for (const input of [rxInput, ryInput, rotationInput])
    input.addEventListener('change', commit)
  for (const select of [largeArcSelect, sweepSelect])
    select.addEventListener('change', commit)

  group.append(fields)
  return group
}

function roundValue(value: number): number {
  return Math.round(value * 1e4) / 1e4
}
