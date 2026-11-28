import { isIP } from 'node:net'

export const UNKNOWN_IP = 'unknown'

/**
 * Client address from `x-real-ip` only (12.5). nginx always overwrites that header, and the app
 * listens on loopback, so `x-forwarded-for` and `cf-connecting-ip` are ignored on purpose.
 * Returns 'unknown' when the header is missing or is not an IP address.
 */
export function getClientIp(headers: Headers): string {
  const raw = headers.get('x-real-ip')?.trim()
  if (!raw || isIP(raw) === 0) return UNKNOWN_IP
  return raw.toLowerCase()
}
