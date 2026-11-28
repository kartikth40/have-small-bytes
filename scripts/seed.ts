/**
 * Idempotent seed: the nine categories and the `site-settings` global (Requirements 1.4, 19.3).
 *
 * Run with `npm run seed` (Payload CLI `payload run`, which loads `.env.local` itself).
 * Safe to run any number of times: categories are upserted by slug, so no duplicates appear.
 * Uses the Local API with `context: { skipRevalidate: true }` so revalidation hooks are skipped.
 */
import { getPayload } from 'payload'

import { BRAND } from '../lib/brand'
import { DEFAULT_CATEGORY_COLOR, isCategoryColor, type CategoryColor } from '../lib/categoryColors'
import { DEFAULT_CATEGORY_ICON, isCategoryIcon, type CategoryIconName } from '../lib/categoryIcons'
import config from '../payload.config'

export const SEED_CATEGORIES = [
  { name: 'Technology & Computing', slug: 'technology-computing', shortName: 'Technology', color: 'blue', icon: 'chip' },
  { name: 'Science & Discovery', slug: 'science-discovery', shortName: 'Science', color: 'teal', icon: 'flask' },
  { name: 'Mathematics & Logic', slug: 'mathematics-logic', shortName: 'Mathematics', color: 'amber', icon: 'sigma' },
  { name: 'Space & Cosmology', slug: 'space-cosmology', shortName: 'Space', color: 'indigo', icon: 'planet' },
  { name: 'Psychology & Behaviour', slug: 'psychology-behaviour', shortName: 'Psychology', color: 'rose', icon: 'brain' },
  { name: 'Philosophy & Big Questions', slug: 'philosophy-big-questions', shortName: 'Philosophy', color: 'plum', icon: 'lightbulb' },
  { name: 'History & Civilization', slug: 'history-civilization', shortName: 'History', color: 'terracotta', icon: 'columns' },
  { name: 'World & Economics', slug: 'world-economics', shortName: 'World', color: 'green', icon: 'globe' },
  { name: 'Personal Growth', slug: 'personal-growth', shortName: 'Growth', color: 'sage', icon: 'sprout' },
] as const

const context = { skipRevalidate: true }

const run = async (): Promise<void> => {
  const payload = await getPayload({ config: await config })

  for (const [index, category] of SEED_CATEGORIES.entries()) {
    const { color, icon, ...base } = category
    const existing = await payload.find({
      collection: 'categories',
      where: { slug: { equals: category.slug } },
      limit: 1,
      depth: 0,
      pagination: false,
      overrideAccess: true,
      context,
    })
    const found = existing.docs[0]
    // Colour and icon: keep the owner's admin choice, but treat the field defaults (`slate`, `hash`)
    // and invalid values as unset. Both are ALWAYS sent: Payload fills an omitted select field with
    // its defaultValue on update, which is how earlier runs reset every category to slate/hash.
    const stored = found as { color?: unknown; icon?: unknown } | undefined
    const keepColor = isCategoryColor(stored?.color) && stored?.color !== DEFAULT_CATEGORY_COLOR
    const keepIcon = isCategoryIcon(stored?.icon) && stored?.icon !== DEFAULT_CATEGORY_ICON
    const data = {
      ...base,
      order: index + 1,
      color: (keepColor ? stored!.color : color) as CategoryColor,
      icon: (keepIcon ? stored!.icon : icon) as CategoryIconName,
    }
    if (found) {
      await payload.update({ collection: 'categories', id: found.id, data, overrideAccess: true, context })
      payload.logger.info(`seed: updated category ${category.slug}`)
    } else {
      await payload.create({ collection: 'categories', data, overrideAccess: true, context })
      payload.logger.info(`seed: created category ${category.slug}`)
    }
  }

  // Global update is itself an upsert, so repeated runs are idempotent.
  await payload.updateGlobal({
    slug: 'site-settings',
    data: {
      siteTitle: BRAND.name,
      tagline: BRAND.tagline,
    },
    overrideAccess: true,
    context,
  })
  payload.logger.info('seed: site-settings updated')

  await payload.destroy()
}

// Top-level await: `payload run` imports this module and exits as soon as the import resolves,
// so the work must finish before the module finishes evaluating. Payload's CLI exits on success.
try {
  await run()
} catch (error) {
  console.error('seed failed:', error)
  process.exit(1)
}
