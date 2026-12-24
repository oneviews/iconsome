export interface SvgAttribute {
  name: string
  value: string
  /** Quote style used when parsing; defaults to double quote when omitted. */
  quote?: '"' | '\''
}

export interface SvgElement {
  type: 'element'
  name: string
  attributes: SvgAttribute[]
  children: SvgNode[]
  selfClosing: boolean
}

export interface SvgText {
  type: 'text'
  value: string
}

export interface SvgComment {
  type: 'comment'
  value: string
}

export interface SvgCdata {
  type: 'cdata'
  value: string
}

export interface SvgDoctype {
  type: 'doctype'
  value: string
}

export interface SvgProcessingInstruction {
  type: 'instruction'
  target: string
  data: string
}

export type SvgNode
  = | SvgElement
    | SvgText
    | SvgComment
    | SvgCdata
    | SvgDoctype
    | SvgProcessingInstruction

export interface SvgDocument {
  type: 'document'
  children: SvgNode[]
}

export function isSvgElement(node: SvgNode): node is SvgElement {
  return node.type === 'element'
}

export function getAttribute(element: SvgElement, name: string): string | undefined {
  return element.attributes.find(attr => attr.name === name)?.value
}

export function getRootElement(doc: SvgDocument): SvgElement {
  const root = doc.children.find(isSvgElement)
  if (!root)
    throw new Error('SVG document has no root element')
  return root
}
