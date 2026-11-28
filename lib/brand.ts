/**
 * Single source of truth for the site's name and logo (a personal blog, no separate publication name).
 * Plain module (no server-only import) so client and server code can both use it.
 */
export const BRAND = {
  name: 'Kartik Thakur',
  shortName: 'KT',
  tagline: 'Big ideas. Small reads.',
  description: 'Big ideas. Small reads. Writing on technology, science, ideas and the world by Kartik Thakur.',
  author: 'Kartik Thakur',
  // On-page logo (header, footer, auth). The PNG carries its own dark square, so it reads on both
  // themes; public/favicon.svg is a white glyph on transparent and is used only as the tab icon.
  logo: '/icon.png',
  favicon: { ico: '/favicon.ico', svg: '/favicon.svg', apple: '/icon.png' },
} as const
