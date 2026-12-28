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
      body: '<path d="M4 11 H13.5 V6.5 L21.5 12 L13.5 17.5 V13 H4 Z" fill="currentColor"/>',
    },
    'check': {
      body: '<path d="M9.5 17.5 L20 7 L21.2 8.2 L9.5 19.9 L2.8 13.2 L4 12 Z" fill="currentColor"/>',
    },
  },
  aliases: {
    tick: {
      parent: 'check',
    },
  },
}
