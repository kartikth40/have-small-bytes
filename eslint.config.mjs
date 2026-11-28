// ESLint flat config. Written to work on ESLint 9 and 10: plain arrays, no FlatCompat,
// no eslintrc-era APIs. eslint-config-next 16 ships flat configs directly.
import coreWebVitals from 'eslint-config-next/core-web-vitals'
import nextTypescript from 'eslint-config-next/typescript'

const serverOnlyImports = [
  'payload',
  '@payload-config',
  'drizzle-orm',
  'pg',
]

const config = [
  {
    ignores: [
      'migrations/**',
      '.next/**',
      '.media/**',
      'node_modules/**',
      'coverage/**',
      'next-env.d.ts',
      'app/(payload)/**/importMap.js',
    ],
  },
  ...coreWebVitals,
  ...nextTypescript,
  {
    // Client import guard (design, Security, 11.2). The full scan lives in
    // scripts/check-client-imports.mjs (task 13.30).
    // `@/lib/cal` (exact path) and `@/server/reader` are allowed in server components.
    files: ['app/\\(frontend\\)/**/page.tsx', 'components/**/*.{ts,tsx}'],
    // Exempt: Admin_Panel components (rendered inside Payload's admin, they receive the Payload
    // instance by design) and the Editor-only live preview (needs payload.auth for its session check).
    ignores: [
      'components/admin/**',
      'app/\\(frontend\\)/live-preview/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: serverOnlyImports.map((name) => ({
            name,
            message: `Do not import "${name}" in pages or components. Use a server module and pass data as props.`,
          })),
          patterns: [
            {
              group: ['payload/*', 'drizzle-orm/*', 'pg/*'],
              message: 'Server-only packages must not be imported in pages or components.',
            },
            {
              group: ['@/server/*', '!@/server/reader', '!@/server/reader/*'],
              message: 'Do not import @/server/* in pages or components (only @/server/reader in server components).',
            },
            {
              group: ['@/lib/cal/*'],
              message: 'Import @/lib/cal (the index) only. Do not reach into its internals.',
            },
          ],
        },
      ],
    },
  },
  {
    // Raw HTML injection is banned everywhere (13.12) ...
    files: ['**/*.{jsx,tsx}'],
    rules: { 'react/no-danger': 'error' },
  },
  {
    // ... except the one renderer that injects Shiki's output. Shiki escapes all code text, and
    // lib/highlight.ts escapes the fallback, so no editor-supplied markup reaches the page.
    files: ['components/rich-text/CodeBlock.tsx'],
    rules: { 'react/no-danger': 'off' },
  },
  {
    // CommonJS ops files loaded by PM2 and Node with `-r`; require() is correct there.
    files: ['**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    files: ['tests/**/*.{ts,tsx}'],
    rules: {
      '@next/next/no-assign-module-variable': 'off',
    },
  },
]

export default config
