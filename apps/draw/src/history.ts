export interface HistoryState<T> {
  readonly past: readonly T[]
  readonly present: T
  readonly future: readonly T[]
}

export const DEFAULT_HISTORY_LIMIT = 100

export function createHistory<T>(present: T): HistoryState<T> {
  return { past: [], present, future: [] }
}

export function pushHistory<T>(history: HistoryState<T>, next: T, limit: number = DEFAULT_HISTORY_LIMIT): HistoryState<T> {
  if (next === history.present)
    return history
  const past = [...history.past, history.present]
  const maxEntries = Math.max(0, limit)
  while (past.length > maxEntries)
    past.shift()
  return { past, present: next, future: [] }
}

/** Replaces the current snapshot without adding an undo step (used for coalesced edits). */
export function replaceHistoryPresent<T>(history: HistoryState<T>, next: T): HistoryState<T> {
  if (next === history.present)
    return history
  return { past: history.past, present: next, future: [] }
}

export function undoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.past.length === 0)
    return history
  const present = history.past[history.past.length - 1]!
  return {
    past: history.past.slice(0, -1),
    present,
    future: [history.present, ...history.future],
  }
}

export function redoHistory<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.future.length === 0)
    return history
  const [present, ...future] = history.future
  return {
    past: [...history.past, history.present],
    present: present!,
    future,
  }
}

export function canUndo<T>(history: HistoryState<T>): boolean {
  return history.past.length > 0
}

export function canRedo<T>(history: HistoryState<T>): boolean {
  return history.future.length > 0
}
