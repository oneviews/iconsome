import { ICONIFY_PACKAGE_NAME } from '@iconsome/iconify/meta'
import { SVG_PACKAGE_NAME } from '@iconsome/svg'

export const WEAVE_PACKAGE_NAME = '@iconsome/weave' as const
export const WEAVE_DEPENDS_ON = [SVG_PACKAGE_NAME, ICONIFY_PACKAGE_NAME] as const

export {
  booleanPathData,
  booleanPolygons,
  flattenPathToPolygonShape,
  pointInPolygonShape,
  ringSignedArea,
  shapeToPathData,
} from './boolean.ts'
export type {
  BooleanOperation,
  BooleanOptions,
  FlattenPathOptions,
  PolygonRing,
  PolygonShape,
} from './boolean.ts'
export {
  addLayer,
  collectLayerIds,
  composeLayerMatrices,
  COMPOSITION_SCHEMA_VERSION,
  CompositionEditor,
  CompositionError,
  computeLayerWorldMatrices,
  createEmptyComposition,
  createGroupLayer,
  createIconLayer,
  createInlineLayer,
  findLayer,
  generateLayerId,
  IDENTITY_LAYER_TRANSFORM,
  layerLocalMatrix,
  layerWorldMatrix,
  moveLayer,
  normalizeComposition,
  normalizeLayerTransform,
  parseComposition,
  removeLayer,
  serializeComposition,
  setLayerTransform,
  updateLayer,
} from './composition.ts'
export type {
  AddIconLayerOptions,
  AddLayerOptions,
  CompositionDocument,
  CompositionErrorCode,
  GroupLayer,
  GroupLayerInput,
  IconLayer,
  IconLayerInput,
  InlineLayer,
  InlineLayerInput,
  Layer,
  LayerPatch,
  LayerTransform,
  MoveLayerOptions,
} from './composition.ts'
export {
  createReferenceSnapshot,
  createReferenceSnapshots,
  inspectCompositionReferences,
  namespaceVersionOf,
  reResolveCompositionReferences,
} from './inspect.ts'
export type {
  CompositionReferenceEntry,
  CompositionReferenceReport,
  CompositionReResolveResult,
  ReferenceChange,
  ReferenceSnapshot,
  ReferenceStatus,
} from './inspect.ts'
export {
  DEFAULT_ICON_HEIGHT,
  DEFAULT_ICON_WIDTH,
  IconNotFoundError,
  InvalidIconReferenceError,
  InvalidNamespaceError,
  NamespaceConflictError,
  NamespaceNotFoundError,
  NamespaceRegistry,
  parseIconReference,
  resolveIconReference,
  WeaveReferenceError,
} from './reference.ts'
export type {
  IconReference,
  ResolvedIcon,
  WeaveReferenceErrorCode,
} from './reference.ts'
export { matrixToSvgTransform, synthesizeComposition } from './synthesize.ts'
export type {
  SynthesizedComposition,
  SynthesizeOptions,
} from './synthesize.ts'
