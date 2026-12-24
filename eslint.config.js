import antfu from '@antfu/eslint-config'

export default antfu({
  typescript: true,
  pnpm: {
    yaml: false,
  },
  ignores: ['**/dist/**', '.github/**'],
  rules: {
    'test/no-import-node-test': 'off',
  },
})
