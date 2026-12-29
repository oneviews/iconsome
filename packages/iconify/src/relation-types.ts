export type RelationMode = 'all' | 'semantic' | 'visual'
export type RelationKind = 'semantic' | 'visual' | 'both'

export interface RelationGlyphDescriptor {
  /** Extra semantic keywords (Carbon metadata: friendlyName / aliases / category / subcategory). */
  keywords: string[]
  /** Base64-encoded 16×16 visual occupancy grid (32 bytes). */
  visual: string
}

export interface RelationIndex {
  format: 'iconsome-relation-index'
  formatVersion: 1
  prefix: string
  glyphs: Record<string, RelationGlyphDescriptor>
  aliases?: Record<string, string>
}

export interface RelationKeywordMetadata {
  format: 'iconsome-relation-metadata'
  formatVersion: 1
  prefix: string
  source?: {
    name?: string
    package?: string
    version?: string
    license?: string
    url?: string
  }
  keywords: Record<string, string[]>
}

export interface RelatedIcon {
  name: string
  reference: string
  score: number
  semanticScore: number
  visualScore: number
  kind: RelationKind
}

export interface FindRelatedOptions {
  limit?: number
  mode?: RelationMode
  minSemanticScore?: number
  minVisualScore?: number
  filterNames?: ReadonlySet<string>
}
