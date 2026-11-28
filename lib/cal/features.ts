/**
 * Effective feature switches for Next.js code (pages, route handlers, server modules).
 * See lib/features.ts for the rules. Server-only module.
 */
import 'server-only'

import config from '@payload-config'
import { getPayload } from 'payload'

import { resolveFeatures, type Features } from '../features'

export type { Features }

export async function getFeatures(): Promise<Features> {
  return resolveFeatures(await getPayload({ config }))
}
