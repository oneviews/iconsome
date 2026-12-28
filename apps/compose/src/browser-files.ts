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

export interface TextFileType {
  description: string
  mimeType: string
  extension: string
}

export interface OpenedTextFile {
  name: string
  text: string
  handle: FileHandleLike | null
}

export interface SaveTextFileOptions {
  text: string
  suggestedName: string
  type: TextFileType
  handle?: FileHandleLike | null
}

export interface SavedTextFile {
  name: string
  handle: FileHandleLike | null
}

export const COMPOSE_FILE_TYPE: TextFileType = {
  description: 'iconsome 组合文件',
  mimeType: 'application/json',
  extension: '.json',
}

export const SVG_FILE_TYPE: TextFileType = {
  description: 'SVG 图标',
  mimeType: 'image/svg+xml',
  extension: '.svg',
}

export const DERIVED_MANIFEST_FILE_TYPE: TextFileType = {
  description: 'iconsome 派生字清单',
  mimeType: 'application/json',
  extension: '.json',
}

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

function acceptTypes(type: TextFileType): FilePickerAcceptType[] {
  return [
    {
      description: type.description,
      accept: {
        [type.mimeType]: [type.extension],
      },
    },
  ]
}

export async function openTextFile(type: TextFileType): Promise<OpenedTextFile | null> {
  const picker = pickerWindow().showOpenFilePicker
  if (typeof picker === 'function') {
    try {
      const handles = await picker.call(window, {
        multiple: false,
        types: acceptTypes(type),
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
  return openWithInput(type)
}

export async function saveTextFile(options: SaveTextFileOptions): Promise<SavedTextFile | null> {
  if (options.handle) {
    await writeToHandle(options.handle, options.text)
    return { name: options.handle.name || options.suggestedName, handle: options.handle }
  }

  const picker = pickerWindow().showSaveFilePicker
  if (typeof picker === 'function') {
    try {
      const handle = await picker.call(window, {
        suggestedName: options.suggestedName,
        types: acceptTypes(options.type),
        excludeAcceptAllOption: false,
      })
      await writeToHandle(handle, options.text)
      return { name: handle.name || options.suggestedName, handle }
    }
    catch (error) {
      if (isAbortError(error))
        return null
      throw error
    }
  }

  downloadText(options.text, options.type.mimeType, options.suggestedName)
  return { name: options.suggestedName, handle: null }
}

async function writeToHandle(handle: FileHandleLike, text: string): Promise<void> {
  const writable = await handle.createWritable()
  await writable.write(text)
  await writable.close()
}

function openWithInput(type: TextFileType): Promise<OpenedTextFile | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = `${type.extension},${type.mimeType}`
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

function downloadText(text: string, mimeType: string, fileName: string): void {
  downloadBlob(new Blob([text], { type: mimeType }), fileName)
}

export function downloadBlob(blob: Blob, fileName: string): void {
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

export async function copyBlobToClipboard(blob: Blob, mimeType = blob.type): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard || typeof navigator.clipboard.write !== 'function')
    throw new Error('当前浏览器不支持复制 PNG 到剪贴板')
  await navigator.clipboard.write([
    new ClipboardItem({ [mimeType]: blob }),
  ])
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
