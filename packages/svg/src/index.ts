export { computeElementBBox, computePathBBox, transformBBox, unionBBox } from './bbox.ts'
export type { BBox, ElementBBoxOptions } from './bbox.ts'
export {
  CANONICAL_PATH_ATTRIBUTE_SET,
  CANONICAL_PATH_ATTRIBUTES,
  CANONICAL_PATH_PRESENTATION_ATTRIBUTE_SET,
  CANONICAL_PATH_PRESENTATION_ATTRIBUTES,
  canonicalizeSvgDocument,
  ellipseToPathData,
  formatCanonicalNumber,
  lineToPathData,
  normalizePathData,
  normalizePrecision,
  polylineToPathData,
  rectToPathData,
  shapeToPathData,
  SvgCanonicalizeError,
  transformCanonicalPathData,
} from './canonical.ts'
export type {
  CanonicalizeSvgOptions,
  EllipsePathInput,
  LinePathInput,
  RectPathInput,
  SvgCanonicalizeErrorCode,
} from './canonical.ts'
export {
  hasClosedSubpaths,
  inspectPathContours,
  orientationFromArea,
  rewindContourShape,
  rewindPathToNonzero,
} from './contours.ts'
export type {
  ContourOrientation,
  ContourRingInfo,
  PathContourInfo,
  RewindContourOptions,
} from './contours.ts'
export { SvgParseError } from './errors.ts'
export { computeGuideSnap, computeGuideSnapInBox } from './guides.ts'
export type { GuideBox, GuideSnapResult, SnapGuide } from './guides.ts'
export { computeMaterialKeylines, MATERIAL_KEYLINE_CORNER_RADIUS, MATERIAL_KEYLINE_GRID } from './keylines.ts'
export type { KeylineCircle, KeylineGrid, KeylineLine, KeylineRect, MaterialKeylines, MaterialKeylineViewBox } from './keylines.ts'
export {
  applyMatrix,
  identityMatrix,
  invertMatrix,
  isIdentityMatrix,
  multiplyMatrices,
  parseTransformList,
  rotateMatrix,
  scaleMatrix,
  skewXMatrix,
  skewYMatrix,
  translateMatrix,
} from './matrix.ts'
export type { Matrix, Point } from './matrix.ts'
export { normalizeSvg, normalizeSvgText } from './normalize.ts'
export type { SvgNormalizeOptions } from './normalize.ts'
export { maxPathCoordinateError, optimizePathData, optimizePathDataWithMetrics } from './optimize.ts'
export type { OptimizePathOptions, PathOptimizationResult } from './optimize.ts'
export { parseSvg } from './parse.ts'
export {
  appendPenCommands,
  freehandPathCommands,
  penPathCommands,
  polylinePathCommands,
} from './path-build.ts'
export type { PenAnchor, PenPathOptions } from './path-build.ts'
export {
  alignPathNodes,
  closestPathSegment,
  closeSubpath,
  convertArcToCubics,
  convertSegmentToCubic,
  convertSegmentToLine,
  deletePathNodes,
  deleteSubpath,
  duplicateSubpath,
  isNodeSmooth,
  joinPathNodes,
  moveControlHandle,
  movePathNodes,
  openSubpath,
  parseCommandsStructure,
  parsePathStructureFromData,
  reverseSubpath,
  setNodeCorner,
  setNodeSmooth,
  splitSubpathAtNode,
  updateArcParameters,
} from './path-editing.ts'
export type {
  ArcParametersUpdate,
  ClosestPathSegment,
  NodeAlignMode,
  SegmentControlSide,
} from './path-editing.ts'
export {
  fitPathCurves,
  fitPointCurves,
  measurePathDeviation,
  simplifyPathCommands,
  tidyPathCommands,
} from './path-fit.ts'
export type {
  SimplifyPathMode,
  SimplifyPathOptions,
  SimplifyPathResult,
  TidyPathOptions,
} from './path-fit.ts'
export { outlinePathStyle } from './path-outline.ts'
export type { OutlinePathOptions, OutlinePathResult } from './path-outline.ts'
export { buildPathSnapTargets, snapPointToTargets } from './path-snap.ts'
export type {
  BuildPathSnapOptions,
  SnapAxisTarget,
  SnapPointResult,
  SnapTargetKind,
  SnapTargets,
} from './path-snap.ts'
export { parsePathStructure, parsePathStructureData, samplePathSegmentPoint } from './path-structure.ts'
export type {
  PathHandle,
  PathHandleSide,
  PathNode,
  PathNodeKind,
  PathPoint,
  PathSegment,
  PathSegmentKind,
  PathStructure,
  PathSubpath,
} from './path-structure.ts'
export { endpointToCenterParameters, parsePathData, serializePathData, transformPathCommands, transformPathData } from './path.ts'
export type { ArcCenterParameters, PathCommand, SvgArcCommand } from './path.ts'
export {
  booleanPathData,
  booleanPolygons,
  flattenPathToPolygonShape,
  pointInPolygonShape,
  polygonShapeToPathData,
  ringSignedArea,
} from './polygon.ts'
export type {
  BooleanOperation,
  BooleanOptions,
  FlattenPathOptions,
  PolygonRing,
  PolygonShape,
} from './polygon.ts'
export { serializeSvg } from './serialize.ts'
export type { SvgSerializeOptions } from './serialize.ts'
export { expandStrokeToOutline, SvgStrokeOutlineError } from './stroke-outline.ts'
export type {
  StrokeLineCap,
  StrokeLineJoin,
  StrokeOutlineErrorCode,
  StrokeOutlineOptions,
  StrokeOutlineResult,
} from './stroke-outline.ts'

export const SVG_PACKAGE_NAME = '@iconsome/svg' as const
export { getAttribute, getRootElement, isSvgElement } from './types.ts'
export type {
  SvgAttribute,
  SvgCdata,
  SvgComment,
  SvgDoctype,
  SvgDocument,
  SvgElement,
  SvgNode,
  SvgProcessingInstruction,
  SvgText,
} from './types.ts'
