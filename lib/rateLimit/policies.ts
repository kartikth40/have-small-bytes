import { createHash } from 'node:crypto'

import { config } from '../config'
import { createMemoryStore } from './memoryStore'
import { getPgStore } from './pgStore'
import { check, type CheckResult, type Policy, type Store } from './window'

export type PolicyName =
  | 'login'
  | 'login-account'
  | 'signup'
  | 'forgot'
  | 'forgot-account'
  | 'reset'
  | 'reset-account'
  | 'comment'
  | 'like'
  | 'username-check'
  | 'views'
  | 'shares'

export type StoreKind = 'pg' | 'memory'

export type ResolvedPolicy = Policy & { name: PolicyName; store: StoreKind }

const MAX_WINDOW_SECONDS = 86_400
const MAX_LIMIT = 1_000_000

/** Design section 8 policy table. `comment` takes its limit from COMMENTS_PER_MINUTE. */
export function defaultPolicies(commentsPerMinute: number): Record<PolicyName, ResolvedPolicy> {
  return {
    login: { name: 'login', limit: 20, windowSeconds: 300, store: 'pg' },
    'login-account': { name: 'login-account', limit: 10, windowSeconds: 300, store: 'pg' },
    signup: { name: 'signup', limit: 5, windowSeconds: 3600, store: 'pg' },
    forgot: { name: 'forgot', limit: 10, windowSeconds: 3600, store: 'pg' },
    'forgot-account': { name: 'forgot-account', limit: 3, windowSeconds: 3600, store: 'pg' },
    reset: { name: 'reset', limit: 10, windowSeconds: 3600, store: 'pg' },
    'reset-account': { name: 'reset-account', limit: 5, windowSeconds: 3600, store: 'pg' },
    comment: { name: 'comment', limit: commentsPerMinute, windowSeconds: 60, store: 'pg' },
    // Like toggles per Reader. Each toggle writes a row and may notify, so scripted clicking is capped.
    like: { name: 'like', limit: 30, windowSeconds: 60, store: 'pg' },
    // Live username checks while typing (debounced in the forms), per IP. Served from memory.
    'username-check': { name: 'username-check', limit: 40, windowSeconds: 60, store: 'memory' },
    views: { name: 'views', limit: 60, windowSeconds: 60, store: 'memory' },
    shares: { name: 'shares', limit: 20, windowSeconds: 60, store: 'memory' },
  }
}

function positiveInt(value: unknown, max: number): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max ? value : undefined
}

/**
 * Applies `RATE_LIMITS_JSON` over the defaults. Each entry is `{ "limit": n, "windowSeconds": n }`
 * or a bare number (the limit). Unknown names and invalid values are ignored.
 */
export function resolvePolicies(
  overrides: Readonly<Record<string, unknown>>,
  commentsPerMinute: number,
): Record<PolicyName, ResolvedPolicy> {
  const policies = defaultPolicies(commentsPerMinute)
  for (const name of Object.keys(policies) as PolicyName[]) {
    if (!Object.prototype.hasOwnProperty.call(overrides, name)) continue
    const entry = overrides[name]
    let limit: number | undefined
    let windowSeconds: number | undefined
    if (typeof entry === 'number') {
      limit = positiveInt(entry, MAX_LIMIT)
    } else if (entry !== null && typeof entry === 'object' && !Array.isArray(entry)) {
      const record = entry as Record<string, unknown>
      limit = positiveInt(record.limit, MAX_LIMIT)
      windowSeconds = positiveInt(record.windowSeconds, MAX_WINDOW_SECONDS)
    }
    policies[name] = {
      ...policies[name],
      limit: limit ?? policies[name].limit,
      windowSeconds: windowSeconds ?? policies[name].windowSeconds,
    }
  }
  return policies
}

let resolved: Record<PolicyName, ResolvedPolicy> | undefined

export function getPolicy(name: PolicyName): ResolvedPolicy {
  resolved ??= resolvePolicies(config.rateLimits, config.commentsPerMinute)
  return resolved[name]
}

let memoryStore: Store | undefined

function storeFor(kind: StoreKind): Store {
  if (kind === 'pg') return getPgStore()
  memoryStore ??= createMemoryStore()
  return memoryStore
}

/** Per-account subjects (emails) are hashed so that no address is stored in `rate_limit_buckets`. */
export function policySubject(name: PolicyName, subject: string): string {
  if (!name.endsWith('-account')) return subject
  return createHash('sha256').update(subject.trim().toLowerCase()).digest('hex').slice(0, 32)
}

export type CheckPolicyOptions = {
  nowMs?: number
  /** Test seam: replaces the store chosen by the policy. */
  store?: Store
}

/** Counts one request against the named policy. */
export async function checkPolicy(
  name: PolicyName,
  subject: string,
  options: CheckPolicyOptions = {},
): Promise<CheckResult> {
  const policy = getPolicy(name)
  const store = options.store ?? storeFor(policy.store)
  return check(policy, policySubject(name, subject), store, options.nowMs ?? Date.now())
}
