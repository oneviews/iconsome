import type { IconifyJSON } from './schema.ts'

export const EXAMPLE_ICONIFY_JSON: IconifyJSON = {
  prefix: 'example',
  info: {
    name: 'Example',
    author: { name: 'iconsome' },
    license: { title: 'MIT', spdx: 'MIT' },
    category: 'General',
    tags: ['example', 'demo'],
    palette: false,
  },
  width: 24,
  height: 24,
  icons: {
    'check': {
      body: '<path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    },
    'arrow-right': {
      body: '<path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    },
  },
  aliases: {
    tick: {
      parent: 'check',
    },
  },
}
