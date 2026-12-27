export type EditMode = 'object' | 'node'

export interface NodeModeTarget {
  id: string
  isPath: boolean
  locked: boolean
  hidden: boolean
}

export type NodeModeEntryReason = 'ok' | 'waiting' | 'multiple' | 'not-path' | 'locked' | 'missing'

export interface NodeModeEntry {
  allowed: boolean
  activePathId: string | null
  waiting: boolean
  reason: NodeModeEntryReason
}

/** Resolves whether the current selection can enter node mode and which path becomes active. */
export function resolveNodeModeEntry(
  selection: readonly string[],
  getTarget: (id: string) => NodeModeTarget | null,
): NodeModeEntry {
  if (selection.length === 0) {
    return {
      allowed: true,
      activePathId: null,
      waiting: true,
      reason: 'waiting',
    }
  }
  if (selection.length > 1) {
    return {
      allowed: false,
      activePathId: null,
      waiting: false,
      reason: 'multiple',
    }
  }
  const target = getTarget(selection[0]!)
  if (!target) {
    return {
      allowed: false,
      activePathId: null,
      waiting: false,
      reason: 'missing',
    }
  }
  if (target.locked || target.hidden) {
    return {
      allowed: false,
      activePathId: null,
      waiting: false,
      reason: 'locked',
    }
  }
  if (!target.isPath) {
    return {
      allowed: false,
      activePathId: null,
      waiting: false,
      reason: 'not-path',
    }
  }
  return {
    allowed: true,
    activePathId: target.id,
    waiting: false,
    reason: 'ok',
  }
}

/** True when a path element can be activated for node editing. */
export function canActivateNodePath(id: string, getTarget: (id: string) => NodeModeTarget | null): boolean {
  const target = getTarget(id)
  return target !== null && target.isPath && !target.locked && !target.hidden
}

export type EscapeAction = 'clear-nodes' | 'exit-node' | 'clear-elements' | 'none'

/** Layered Escape behavior: node selection -> node mode -> object selection. */
export function resolveEscapeAction(
  mode: EditMode,
  hasNodeSelection: boolean,
  hasElementSelection: boolean,
): EscapeAction {
  if (mode === 'node') {
    return hasNodeSelection
      ? 'clear-nodes'
      : 'exit-node'
  }
  return hasElementSelection
    ? 'clear-elements'
    : 'none'
}

/** Maps mode shortcut keys to edit modes (V = object, A = node). */
export function resolveModeShortcut(key: string): EditMode | null {
  const normalized = key.toLowerCase()
  if (normalized === 'v')
    return 'object'
  if (normalized === 'a')
    return 'node'
  return null
}

export function nodeModeEntryMessage(reason: NodeModeEntryReason): string | null {
  switch (reason) {
    case 'multiple':
      return '请先选中单个未锁定的路径再进入节点模式'
    case 'not-path':
      return '只有 <path> 元素支持节点编辑'
    case 'locked':
      return '该路径已锁定或隐藏，无法进入节点模式'
    case 'missing':
      return '未找到可编辑的路径'
    default:
      return null
  }
}
