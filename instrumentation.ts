/**
 * Startup hook (design section 1). Validates the environment once, on the Node.js runtime only.
 *
 * `lib/config.ts` parses `process.env` when it is first imported. On an invalid environment it
 * logs one `[config] NAME: rule` line per problem (never the value) and throws, so importing it
 * here stops the process. The import is dynamic so the edge runtime never loads the module.
 *
 * After validation the Shiki highlighter is created once (design section 4). Preloading never
 * throws: if it fails, `highlight()` falls back to escaped plain text.
 *
 * Logs one `[startup] ready` line with the running release, and `onRequestError` adds the route
 * to every page, route handler and server action error (Next.js prints the stack itself).
 */
import type { Instrumentation } from 'next'

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  await import('./lib/config')
  const { preloadHighlighter } = await import('./lib/highlight')
  await preloadHighlighter()

  const [{ log }, { realpathSync }, path] = await Promise.all([import('./lib/log'), import('node:fs'), import('node:path')])
  let release = 'dev'
  try {
    // /opt/hsb/current is a symlink to /opt/hsb/releases/<release>.
    release = path.basename(realpathSync(process.cwd()))
  } catch {
    // Keep 'dev'.
  }
  log.info('startup', 'ready', { release, node: process.version, env: process.env.NODE_ENV })
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { log, describeError } = await import('./lib/log')
  const fields = {
    method: request.method,
    // Path only: query strings can hold search terms or usernames.
    path: request.path.split('?')[0],
    route: context.routePath,
    type: context.routeType,
  }
  const { summary } = describeError(error)
  // Scanners post fake server-action ids ("Received \"x\""). Not a bug: one warning line, no stack.
  if (/Server Reference ID|failed-to-find-server-action|Failed to find Server Action/i.test(summary)) {
    log.warn('request', 'invalid server action request', fields)
    return
  }
  log.error('request', 'request failed', error, fields)
}
