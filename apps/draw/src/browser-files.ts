import { normalizeFileName } from './workspace.ts'

export interface WritableFileStreamLike {
  write: (data: string) => Promise<void>
  close: () => Promise<void>
}

export interface FileHandleLike {
  readonly name: string
  getFile: () => Promise<File>
  createWritable: () => Promise<WritableFileStreamLike>
}

interface FilePickerAcceptType {
  description?: string
  accept: Record<string, string[]>
}

interface OpenFilePickerOptions {
  multiple?: boolean
  types?: FilePickerAcceptType[]
  excludeAcceptAllOption?: boolean
}

interface SaveFilePickerOptions {
  suggestedName?: string
  types?: FilePickerAcceptType[]
  excludeAcceptAllOption?: boolean
}

interface FilePickerWindow {
  showOpenFilePicker?: (options?: OpenFilePickerOptions) => Promise<FileHandleLike[]>
  showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileHandleLike>
}

export interface OpenedSvgFile {
  name: string
  text: string
  handle: FileHandleLike | null
}

export interface SaveSvgFileOptions {
  text: string
  suggestedName: string
  handle?: FileHandleLike | null
}

export interface SavedSvgFile {
  name: string
  handle: FileHandleLike | null
}

const SVG_PICKER_TYPES: FilePickerAcceptType[] = [
  {
    description: 'SVG 图标',
    accept: {
      'image/svg+xml': ['.svg'],
    },
  },
]

function pickerWindow(): FilePickerWindow {
  return window as unknown as FilePickerWindow
}

function isAbortError(error: unknown): boolean {
  if (error instanceof DOMException)
    return error.name === 'AbortError'
  return typeof error === 'object'
    && error !== null
    && 'name' in error
    && (error as { name?: unknown }).name === 'AbortError'
}

export async function openSvgFile(): Promise<OpenedSvgFile | null> {
  const picker = pickerWindow().showOpenFilePicker
  if (typeof picker === 'function') {
    try {
      const handles = await picker.call(window, {
        multiple: false,
        types: SVG_PICKER_TYPES,
        excludeAcceptAllOption: false,
      })
      const handle = handles[0]
      if (!handle)
        return null
      const file = await handle.getFile()
      return { name: file.name || handle.name, text: await file.text(), handle }
    }
    catch (error) {
      if (isAbortError(error))
        return null
      throw error
    }
  }
  return openSvgWithInput()
}

export async function saveSvgFile(options: SaveSvgFileOptions): Promise<SavedSvgFile | null> {
  const suggestedName = normalizeFileName(options.suggestedName)
  if (options.handle) {
    await writeToHandle(options.handle, options.text)
    return { name: options.handle.name || suggestedName, handle: options.handle }
  }

  const picker = pickerWindow().showSaveFilePicker
  if (typeof picker === 'function') {
    try {
      const handle = await picker.call(window, {
        suggestedName,
        types: SVG_PICKER_TYPES,
        excludeAcceptAllOption: false,
      })
      await writeToHandle(handle, options.text)
      return { name: handle.name || suggestedName, handle }
    }
    catch (error) {
      if (isAbortError(error))
        return null
      throw error
    }
  }

  downloadSvg(options.text, suggestedName)
  return { name: suggestedName, handle: null }
}

async function writeToHandle(handle: FileHandleLike, text: string): Promise<void> {
  const writable = await handle.createWritable()
  await writable.write(text)
  await writable.close()
}

function openSvgWithInput(): Promise<OpenedSvgFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.svg,image/svg+xml'
    input.style.display = 'none'

    const cleanup = (): void => {
      input.remove()
    }

    input.addEventListener('change', () => {
      const file = input.files?.[0] ?? null
      cleanup()
      if (!file) {
        resolve(null)
        return
      }
      file.text()
        .then(text => resolve({ name: file.name, text, handle: null }))
        .catch((error: unknown) => reject(error))
    })
    input.addEventListener('cancel', () => {
      cleanup()
      resolve(null)
    })

    document.body.append(input)
    input.click()
  })
}

function downloadSvg(text: string, fileName: string): void {
  const blob = new Blob([text], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.style.display = 'none'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(text)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.append(textarea)
  textarea.select()
  const succeeded = document.execCommand('copy')
  textarea.remove()
  if (!succeeded)
    throw new Error('当前浏览器不支持复制到剪贴板')
}
