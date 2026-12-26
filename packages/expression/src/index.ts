export { ExpressionError, serializeExpression } from './ast.ts'
export type { ExpressionCallNode, ExpressionErrorCode, ExpressionNode, ExpressionReferenceNode, ExpressionValue } from './ast.ts'
export { evaluateExpressionCached, ExpressionCache, expressionCacheKey, namespaceVersionSignature, stableHash } from './cache.ts'
export type { ExpressionCacheStats } from './cache.ts'
export {
  collectExpressionReferences,
  DEFAULT_DERIVED_PREFIX,
  DERIVED_MANIFEST_FORMAT,
  DERIVED_MANIFEST_VERSION,
  DerivedGlyphError,
  DerivedRegistry,
  validateDerivedManifest,
} from './derived.ts'
export type {
  DerivedDependency,
  DerivedDerivedDrift,
  DerivedDriftOptions,
  DerivedDriftReport,
  DerivedGlyphErrorCode,
  DerivedGlyphRecord,
  DerivedIconifyOptions,
  DerivedManifest,
  RegisterDerivedOptions,
} from './derived.ts'
export {
  DEFAULT_EXPRESSION_LIMITS,
  diffExpressionReferences,
  evaluateExpression,
} from './evaluator.ts'
export type {
  EvaluatedExpression,
  EvaluateExpressionOptions,
  ExpressionLimits,
  ReferenceDrift,
} from './evaluator.ts'
export { EXPRESSION_DEPENDS_ON, EXPRESSION_PACKAGE_NAME } from './meta.ts'
export { canonicalizeExpression, DEFAULT_MAX_EXPRESSION_LENGTH, parseExpression } from './parser.ts'
export type { ParseExpressionOptions } from './parser.ts'
