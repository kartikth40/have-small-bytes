/**
 * DEV ONLY demo data: sample tags, cover images and published articles for local work.
 *
 * Run with `npm run seed:demo` after `npm run seed`. Refuses to run when NODE_ENV=production.
 * Never part of deployment. Idempotent: tags, covers and articles are upserted by slug or alt text.
 * Uses `context: { skipRevalidate: true }` so revalidation hooks are skipped.
 *
 * Each article gets a generated cover image (a simple SVG rendered to PNG with Sharp), uploaded
 * through the real Media collection, so the Publish_Checklist (cover image with alt text) passes
 * and the single-image pipeline (D-18: one WebP, max 1600 px, metadata stripped) is exercised.
 */
import { getPayload } from 'payload'
import sharp from 'sharp'

import config from '../payload.config'

import type { Post } from '../payload-types'

if (process.env.NODE_ENV === 'production') {
  console.error('seed:demo refuses to run when NODE_ENV=production.')
  process.exit(1)
}

const context = { skipRevalidate: true }

const DEMO_TAGS = [
  { name: 'Demo', slug: 'demo' },
  { name: 'Basics', slug: 'basics' },
  { name: 'Explainer', slug: 'explainer' },
]

type DemoPost = {
  title: string
  slug: string
  category: string
  tags: string[]
  excerpt: string
  colours: [string, string]
  paragraphs: string[]
}

const DEMO_POSTS: DemoPost[] = [
  {
    title: 'Demo: how a hash map works',
    slug: 'demo-how-a-hash-map-works',
    category: 'technology-computing',
    tags: ['demo', 'explainer'],
    excerpt: 'Why looking something up in a hash map takes about the same time whether it holds ten items or ten million.',
    colours: ['#0f5f66', '#e7f2f1'],
    paragraphs: [
      'A hash map stores values under keys. To find a value, it does not search the whole collection: it turns the key into a number, called a hash, and uses that number to jump straight to a slot.',
      'Two different keys can land in the same slot. That is a collision, and every hash map needs a way to handle it, for example by keeping a short list in each slot.',
      'When the map gets too full, collisions become common and lookups slow down. So the map grows, usually doubling its slots, and moves every entry to its new place.',
    ],
  },
  {
    title: 'Demo: why the sky is dark at night',
    slug: 'demo-why-the-sky-is-dark-at-night',
    category: 'space-cosmology',
    tags: ['demo', 'basics'],
    excerpt: 'If the universe has countless stars, every line of sight should end on one. So why is the night sky dark?',
    colours: ['#1b1a2e', '#c9c4ff'],
    paragraphs: [
      'This puzzle is known as Olbers’ paradox. In an infinite, unchanging universe filled with stars, the whole sky would glow as brightly as the surface of the Sun.',
      'The answer is that the universe has a finite age. Light from very distant stars has not had time to reach us yet, so most lines of sight end in darkness.',
      'The expansion of the universe also stretches light from far galaxies into longer wavelengths, moving much of it out of the range our eyes can see.',
    ],
  },
  {
    title: 'Demo: small habits that last',
    slug: 'demo-small-habits-that-last',
    category: 'personal-growth',
    tags: ['demo'],
    excerpt: 'Big changes rarely stick. Tiny, specific actions tied to something you already do usually do.',
    colours: ['#6b3d1f', '#f6e7d8'],
    paragraphs: [
      'A habit that needs a lot of willpower fails on the first bad day. A habit small enough to do on your worst day survives it.',
      'Attach the new action to an existing routine: after I pour my morning coffee, I write one sentence. The routine becomes the reminder.',
      'Track the streak, not the size. Once the habit is automatic, it is easy to make it bigger.',
    ],
  },
]

const text = (value: string) => ({ type: 'text', text: value, format: 0, detail: 0, mode: 'normal', style: '', version: 1 })

const content = (paragraphs: string[]): Post['content'] => ({
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    direction: 'ltr',
    children: [
      ...paragraphs.slice(0, 1).map((p) => ({
        type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [text(p)],
      })),
      { type: 'heading', tag: 'h2', format: '', indent: 0, version: 1, direction: 'ltr', children: [text('How it works')] },
      ...paragraphs.slice(1).map((p) => ({
        type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', children: [text(p)],
      })),
    ],
  },
} as unknown as Post['content'])

/** A simple editorial cover: two-colour field with a large circle, rendered to PNG by Sharp. */
const coverPng = async ([ink, paper]: [string, string]): Promise<Buffer> => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1012" viewBox="0 0 1800 1012">
    <rect width="1800" height="1012" fill="${paper}"/>
    <circle cx="1260" cy="506" r="360" fill="${ink}"/>
    <rect x="160" y="420" width="640" height="24" rx="12" fill="${ink}" opacity="0.85"/>
    <rect x="160" y="490" width="460" height="24" rx="12" fill="${ink}" opacity="0.55"/>
    <rect x="160" y="560" width="300" height="24" rx="12" fill="${ink}" opacity="0.3"/>
  </svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}

const run = async (): Promise<void> => {
  const payload = await getPayload({ config: await config })

  const tagIds = new Map<string, number>()
  for (const tag of DEMO_TAGS) {
    const found = (
      await payload.find({
        collection: 'tags',
        where: { slug: { equals: tag.slug } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        context,
      })
    ).docs[0]
    const doc = found ?? (await payload.create({ collection: 'tags', data: tag, overrideAccess: true, context }))
    tagIds.set(tag.slug, doc.id)
  }

  for (const post of DEMO_POSTS) {
    const category = (
      await payload.find({
        collection: 'categories',
        where: { slug: { equals: post.category } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        context,
      })
    ).docs[0]
    if (!category) {
      throw new Error(`Category "${post.category}" not found. Run "npm run seed" first.`)
    }

    const existing = (
      await payload.find({
        collection: 'posts',
        where: { slug: { equals: post.slug } },
        limit: 1,
        depth: 0,
        draft: true,
        overrideAccess: true,
        context,
      })
    ).docs[0]
    if (existing) {
      payload.logger.info(`seed:demo: post ${post.slug} already exists`)
      continue
    }

    // Reuse the cover if an earlier, interrupted run already uploaded it.
    const alt = `Demo cover for "${post.title.replace(/^Demo: /, '')}": abstract shapes`
    const existingCover = (
      await payload.find({
        collection: 'media',
        where: { alt: { equals: alt } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
        context,
      })
    ).docs[0]
    const cover =
      existingCover ??
      (await (async () => {
        const data = await coverPng(post.colours)
        return payload.create({
          collection: 'media',
          data: { alt, license: 'own-work', credit: 'Generated by seed:demo' },
          file: { data, mimetype: 'image/png', name: `${post.slug}.png`, size: data.length },
          overrideAccess: true,
          context,
        })
      })())

    await payload.create({
      collection: 'posts',
      data: {
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt,
        content: content(post.paragraphs),
        coverImage: cover.id,
        category: category.id,
        tags: post.tags.map((slug) => tagIds.get(slug)!),
        demo: true,
        publishedAt: new Date().toISOString(),
        _status: 'published',
      },
      overrideAccess: true,
      context,
    })
    payload.logger.info(`seed:demo: created post ${post.slug}`)
  }

  await payload.destroy()
}

// Top-level await: `payload run` exits as soon as the import resolves, so finish the work first.
try {
  await run()
} catch (error) {
  console.error('seed:demo failed:', error)
  process.exit(1)
}
