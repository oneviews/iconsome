export default {
  ignoreFiles: ['**/dist/**', '**/node_modules/**'],
  rules: {
    'block-no-empty': true,
    'color-no-invalid-hex': true,
    'declaration-block-no-duplicate-properties': [
      true,
      { ignore: ['consecutive-duplicates-with-different-values'] },
    ],
    'declaration-block-no-redundant-longhand-properties': true,
    'no-duplicate-selectors': true,
    'no-invalid-position-at-import-rule': true,
    'selector-max-id': 0,
    'declaration-no-important': true,
    'custom-property-pattern': '^[a-z][a-z0-9-]*$',
    'color-function-notation': 'modern',
    'alpha-value-notation': 'percentage',
  },
}
