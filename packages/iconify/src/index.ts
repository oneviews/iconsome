export {
  buildNamespace,
  buildSetsRoot,
  createPreviewNamespace,
  IconifyBuildError,
  writeBuiltNamespaces,
} from './build.ts'

export type {
  BuildNamespaceOptions,
  BuiltNamespace,
  PreviewAlias,
  PreviewIcon,
  PreviewIndex,
  PreviewIndexEntry,
  PreviewNamespace,
  WriteBuildOptions,
  WrittenBuild,
} from './build.ts'
export { createCollectionEntry, createCollectionsIndex } from './collections.ts'
export type { CollectionEntry, CollectionLicense, CollectionsIndex, CollectionSource, CreateCollectionEntryOptions } from './collections.ts'
export {
  addIconToNamespace,
  createNamespaceScaffold,
  IconifyContributeError,
  listNamespaces,
  removeFromNamespace,
  updateNamespaceMeta,
  upsertIconAlias,
} from './contribute.ts'
export type {
  AddIconOptions,
  AddIconResult,
  IconAliasOptions,
  IconAliasResult,
  IconifyContributeErrorCode,
  ListNamespacesOptions,
  NamespaceListing,
  NamespaceListingAlias,
  NamespaceMetaOptions,
  NamespaceMetaResult,
  NamespaceScaffoldOptions,
  NamespaceScaffoldResult,
  RemoveFromNamespaceOptions,
  RemoveFromNamespaceResult,
} from './contribute.ts'

export {
  buildDerivedNamespace,
  DERIVED_MANIFEST_FORMAT,
  DERIVED_MANIFEST_VERSION,
  parseDerivedManifest,
  readDerivedManifestFile,
  writeDerivedNamespace,
} from './derived.ts'
export type {
  BuildDerivedOptions,
  DerivedExportResult,
  DerivedManifestGlyphInput,
  DerivedManifestInput,
} from './derived.ts'
export { editNamespaceEntry } from './edit.ts'
export type { EditNamespaceEntryOptions, EditNamespaceEntryResult } from './edit.ts'

export { EXAMPLE_ICONIFY_JSON } from './example.ts'
export { exportNamespace, inspectNamespace, searchNamespaceEntries } from './inspect.ts'
export type {
  ExportedNamespace,
  ExportNamespaceOptions,
  InspectNamespaceOptions,
  NamespaceDependencies,
  NamespaceEntryInspection,
  NamespaceInspection,
  NamespaceSearchEntry,
  NamespaceSearchOptions,
  NamespaceSearchResult,
} from './inspect.ts'
export { deleteNamespace, renameNamespace } from './maintain.ts'

export type {
  DeleteNamespaceOptions,
  DeleteNamespaceResult,
  RenameNamespaceOptions,
  RenameNamespaceResult,
} from './maintain.ts'
export { ICONIFY_DEPENDS_ON, ICONIFY_PACKAGE_NAME } from './meta.ts'
export {
  createNamespaceManifest,
  exportNamespaceSourceFiles,
  NamespaceOperationError,
  normalizeIconBody,
  parseNamespaceJson,
  removeNamespaceEntry,
  renderIconSource,
  serializeNamespaceJson,
  setNamespaceIcon,
  updateNamespaceEntry,
  updateNamespaceManifestMeta,
  upsertNamespaceAlias,
} from './namespace.ts'
export type {
  CreateNamespaceManifestOptions,
  NamespaceEntryPatch,
  NamespaceMetaPatch,
  NamespaceOperationErrorCode,
  ParseNamespaceJsonOptions,
  RemoveNamespaceEntryOptions,
  RemoveNamespaceEntryResult,
  SetNamespaceIconOptions,
  SetNamespaceIconResult,
  UpdateNamespaceEntryOptions,
  UpdateNamespaceEntryResult,
  UpdateNamespaceMetaResult,
  UpsertNamespaceAliasOptions,
  UpsertNamespaceAliasResult,
} from './namespace.ts'
export { IconNormalizeError, normalizedIconToSvg, normalizeIconSvg } from './normalize.ts'
export type { IconNormalizeErrorCode, NormalizedIcon } from './normalize.ts'
export {
  checkIconBudget,
  checkNamespaceBudget,
  DEFAULT_ICON_BUDGET,
  DEFAULT_NAMESPACE_BUDGET,
  measureCompression,
  optimizeIconArtifact,
  optimizeIconBody,
  resolveNamespaceBudget,
} from './optimize.ts'
export type {
  CompressionMetrics,
  IconBudget,
  IconOptimizationMetrics,
  NamespaceBudget,
  NamespaceOptimizationMetrics,
  OptimizationBudgetViolation,
  OptimizeIconArtifactResult,
  OptimizeIconBodyResult,
  OptimizeIconOptions,
} from './optimize.ts'
export {
  findDuplicatePrefixes,
  findIconNameConflicts,
  getNamespacePaths,
  ICON_NAME_MAX_LENGTH,
  ICON_NAME_PATTERN,
  ICONIFY_JSON_FILENAME,
  ICONS_DIRECTORY_NAME,
  isValidIconName,
  isValidPrefixName,
  PREFIX_MAX_LENGTH,
  PREFIX_MIN_LENGTH,
  PREFIX_PATTERN,
  RESERVED_ICON_NAMES,
  RESERVED_PREFIXES,
  validateIconName,
  validatePrefixName,
} from './schema.ts'
export type {
  IconifyAlias,
  IconifyDimensions,
  IconifyIcon,
  IconifyIconSet,
  IconifyInfo,
  IconifyInfoAuthor,
  IconifyInfoLicense,
  IconifyJSON,
  NamespacePaths,
} from './schema.ts'

export { matchesSearchQuery, matchesSearchTokens, tokenizeSearchQuery } from './search.ts'
export type { SearchToken } from './search.ts'
export { addIconsBatch, cloneNamespace, importNamespace } from './transfer.ts'
export type {
  AddIconsBatchOptions,
  AddIconsBatchResult,
  BatchAddIconInput,
  CloneNamespaceOptions,
  CloneNamespaceResult,
  ImportNamespaceOptions,
  ImportNamespaceResult,
  NamespaceImportConflict,
  NamespaceImportMode,
  NamespaceImportSourceKind,
} from './transfer.ts'
export {
  findDuplicateJsonKeys,
  validateIconifyData,
  validateNamespaceDirectory,
  validateSetsRoot,
} from './validate.ts'
export type {
  DuplicateJsonKey,
  NamespaceValidationResult,
  SetsValidationResult,
  ValidateIconifyDataOptions,
  ValidateNamespaceOptions,
  ValidateSetsOptions,
  ValidationIssue,
} from './validate.ts'
