/**
 * Startup hook (design section 1). Validates the environment once, on the Node.js runtime only.
 *
 * `lib/config.ts` parses `process.env` when it is first imported. On an invalid environment it
 * logs one `[config] NAME: rule` line per problem (never the value) and throws, so importing it
 * here stops the process. This file adds no logging of its own, so nothing is logged twice.
 * The import is dynamic so the edge runtime never loads the module.
 *
 * After validation the Shiki highlighter is created once (design section 4). Preloading never
 * throws: if it fails, `highlight()` falls back to escaped plain text.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  await import('./lib/config')
  const { preloadHighlighter } = await import('./lib/highlight')
  await preloadHighlighter()
}
