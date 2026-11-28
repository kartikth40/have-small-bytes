import type { Access, Where } from 'payload'

/**
 * Combines access rules with OR. Any `true` grants access. Otherwise the `where`
 * constraints are OR-ed. No granting rule means no access.
 */
export const anyOf =
  (...rules: Access[]): Access =>
  async (args) => {
    const wheres: Where[] = []
    for (const rule of rules) {
      const result = await rule(args)
      if (result === true) return true
      if (result && typeof result === 'object') wheres.push(result)
    }
    if (wheres.length === 0) return false
    return wheres.length === 1 ? wheres[0] : { or: wheres }
  }
