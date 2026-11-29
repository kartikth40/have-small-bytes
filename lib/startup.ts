/**
 * Node-only startup line, loaded from instrumentation.ts when NEXT_RUNTIME is 'nodejs'.
 * Kept out of instrumentation.ts because that file is also compiled for the Edge runtime,
 * where Node built-ins (`node:fs`, `node:path`) are not allowed.
 */
import { realpathSync } from 'node:fs'
import path from 'node:path'

import { log } from './log'

/** Logs `[startup] ready` with the running release (the /opt/hsb/current symlink target). */
export function logStartup(): void {
  let release = 'dev'
  try {
    release = path.basename(realpathSync(process.cwd()))
  } catch {
    // Keep 'dev'.
  }
  log.info('startup', 'ready', { release, node: process.version, env: process.env.NODE_ENV })
}
