import type { IconifyJSON } from './schema.ts'

export const EXAMPLE_ICONIFY_JSON: IconifyJSON = {
  prefix: 'example',
  info: {
    name: 'Example',
    total: 3,
    version: '0.1.0+a769df99',
    author: { name: 'iconsome' },
    license: { title: 'MIT', spdx: 'MIT' },
    category: 'General',
    tags: ['example', 'demo'],
    palette: false,
  },
  width: 24,
  height: 24,
  icons: {
    'arrow-right': {
      body: '<path d="M5 12 H19 M13 6 L19 12 L13 18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>',
    },
    'check': {
      body: '<path d="M20 6 L9 17 L4 12" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>',
    },
  },
  aliases: {
    tick: {
      parent: 'check',
    },
  },
}
