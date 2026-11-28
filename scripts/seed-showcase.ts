/**
 * Showcase content: three published articles that together use every feature of the article
 * editor, for testing the live site (local or production).
 *
 *   1. "Showcase: writing and formatting"  headings h2-h4, bold, italic, bold italic, external and
 *      internal links, bullet, numbered and nested lists, blockquote, all four callout variants,
 *      key takeaways, sources, tags, featured flag.
 *   2. "Showcase: code blocks"             TypeScript with file name and highlighted lines, bash,
 *      Python, SQL, JSON, YAML, diff, a very long line (horizontal scroll), plain text.
 *   3. "Showcase: images and video"        cover, inline image with caption, figure inline / wide /
 *      full width, a 2400 px source (stored at most 1600 px), a portrait image, YouTube with poster.
 *   Each article lists the other two as related posts.
 *
 * Run:     npm run seed:showcase
 * VPS:     cd /opt/hsb/current && NODE_ENV=production node -r ./ops/pm2/load-env.cjs \
 *            node_modules/payload/bin.js run scripts/seed-showcase.ts --use-swc
 * Remove:  the same command with SHOWCASE_REMOVE=1 in front: deletes the three articles, their
 *          images and the `showcase` tag. Nothing else is touched.
 *
 * Every article is marked `demo: true`: it shows a "Demo post" notice and is visible on the site only
 * while SHOW_DEMO_POSTS=true (never in the RSS feed or the sitemap). Seed once; toggle with the env var.
 *
 * Idempotent: existing showcase articles are left as they are (remove first to recreate them).
 * Revalidation hooks are skipped (CLI process). Afterwards clear the page cache and reload:
 *   rm -rf /opt/hsb/current/.next/cache && pm2 reload hsb-web     (VPS)   or restart `npm run dev`.
 */
import { randomBytes } from 'node:crypto'

import { getPayload } from 'payload'
import sharp from 'sharp'

import config from '../payload.config'

import type { Post } from '../payload-types'

const context = { skipRevalidate: true }
const SLUGS = {
  writing: 'showcase-writing-and-formatting',
  code: 'showcase-code-blocks',
  media: 'showcase-images-and-video',
} as const
const ALT_PREFIX = 'Showcase: '
const TAG = { name: 'Showcase', slug: 'showcase' }

// ---------------------------------------------------------------- Lexical node helpers

const id = () => randomBytes(12).toString('hex')
const BOLD = 1
const ITALIC = 2

type Node = Record<string, unknown>
type Inline = Node

const t = (text: string, format = 0): Inline => ({ type: 'text', text, format, detail: 0, mode: 'normal', style: '', version: 1 })
const b = (text: string) => t(text, BOLD)
const i = (text: string) => t(text, ITALIC)
const bi = (text: string) => t(text, BOLD | ITALIC)
const base = { direction: 'ltr', format: '', indent: 0, version: 1 }

const p = (...children: Array<Inline | string>): Node => ({
  ...base,
  type: 'paragraph',
  textFormat: 0,
  children: children.map((c) => (typeof c === 'string' ? t(c) : c)),
})
const h = (tag: 'h2' | 'h3' | 'h4', text: string): Node => ({ ...base, type: 'heading', tag, children: [t(text)] })
const quote = (...children: Array<Inline | string>): Node => ({
  ...base,
  type: 'quote',
  children: children.map((c) => (typeof c === 'string' ? t(c) : c)),
})
const link = (url: string, text: string, newTab = false): Inline => ({
  ...base,
  type: 'link',
  version: 3,
  id: id(),
  fields: { linkType: 'custom', url, newTab },
  children: [t(text)],
})

type Item = string | Inline[] | { text: string; children: Item[]; ordered?: boolean }
const list = (ordered: boolean, items: Item[], indent = 0): Node => {
  const children: Node[] = []
  let value = 1
  for (const item of items) {
    if (typeof item === 'string' || Array.isArray(item)) {
      const inlines = typeof item === 'string' ? [t(item)] : item
      children.push({ ...base, indent, type: 'listitem', value: value++, children: inlines })
    } else {
      children.push({ ...base, indent, type: 'listitem', value: value++, children: [t(item.text)] })
      // Lexical nests a list inside its own list item.
      children.push({
        ...base,
        indent,
        type: 'listitem',
        value: value++,
        children: [list(item.ordered ?? ordered, item.children, indent + 1)],
      })
    }
  }
  return { ...base, indent, type: 'list', listType: ordered ? 'number' : 'bullet', tag: ordered ? 'ol' : 'ul', start: 1, children }
}

const root = (children: Node[]) => ({ root: { ...base, type: 'root', children } })
const block = (blockType: string, fields: Record<string, unknown>): Node => ({
  type: 'block',
  version: 2,
  format: '',
  fields: { id: id(), blockName: '', blockType, ...fields },
})
const callout = (variant: 'note' | 'tip' | 'warning' | 'definition', ...paragraphs: Node[]) =>
  block('callout', { variant, body: root(paragraphs) })
const takeaways = (...items: string[]) => block('keyTakeaways', { items: items.map((text) => ({ id: id(), text })) })
const code = (language: string, source: string, filename?: string, highlight: number[] = []) =>
  block('code', {
    language,
    code: source,
    ...(filename ? { filename } : {}),
    highlightLines: highlight.map((line) => ({ id: id(), line })),
  })
const figure = (media: number | string, size: 'inline' | 'wide' | 'full', caption: string) =>
  block('figure', { media, size, caption })
const youtube = (videoId: string, title: string, poster?: number | string) =>
  block('youtube', { videoId, title, ...(poster ? { poster } : {}) })
const upload = (media: number | string, caption: string): Node => ({
  type: 'upload',
  version: 3,
  format: '',
  id: id(),
  relationTo: 'media',
  value: media,
  fields: { caption },
})

// ---------------------------------------------------------------- Generated images

type Art = { w: number; h: number; ink: string; paper: string; accent: string; shape: 'circles' | 'bars' | 'grid' | 'wave' }

/** Abstract SVG art rendered to PNG (no text, so no fonts are needed on the server). */
async function art({ w, h, ink, paper, accent, shape }: Art): Promise<Buffer> {
  let body = ''
  if (shape === 'circles') {
    body = `<circle cx="${w * 0.68}" cy="${h * 0.5}" r="${h * 0.36}" fill="${ink}"/>
      <circle cx="${w * 0.36}" cy="${h * 0.62}" r="${h * 0.18}" fill="${accent}" opacity="0.85"/>`
  } else if (shape === 'bars') {
    body = Array.from({ length: 7 }, (_, k) => {
      const bh = h * (0.2 + 0.1 * ((k * 3) % 7))
      return `<rect x="${w * (0.1 + k * 0.115)}" y="${h * 0.85 - bh}" width="${w * 0.08}" height="${bh}" rx="${w * 0.01}" fill="${k % 2 ? accent : ink}"/>`
    }).join('')
  } else if (shape === 'grid') {
    body = Array.from({ length: 24 }, (_, k) => {
      const col = k % 6
      const row = Math.floor(k / 6)
      const fill = (col + row) % 3 === 0 ? accent : ink
      return `<rect x="${w * (0.08 + col * 0.145)}" y="${h * (0.1 + row * 0.205)}" width="${w * 0.12}" height="${h * 0.17}" rx="${w * 0.012}" fill="${fill}" opacity="${0.45 + ((k * 7) % 5) * 0.1}"/>`
    }).join('')
  } else {
    body = `<path d="M0 ${h * 0.6} C ${w * 0.25} ${h * 0.35}, ${w * 0.5} ${h * 0.85}, ${w} ${h * 0.5} L ${w} ${h} L 0 ${h} Z" fill="${ink}"/>
      <path d="M0 ${h * 0.75} C ${w * 0.3} ${h * 0.55}, ${w * 0.6} ${h}, ${w} ${h * 0.7} L ${w} ${h} L 0 ${h} Z" fill="${accent}" opacity="0.8"/>`
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${paper}"/>${body}</svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}

const IMAGES = {
  coverWriting: { alt: 'abstract circles in teal and sand', art: { w: 1800, h: 1012, ink: '#1f5f55', paper: '#eef4f2', accent: '#d9a441', shape: 'circles' } },
  coverCode: { alt: 'abstract bar chart in indigo', art: { w: 1800, h: 1012, ink: '#3d3f8f', paper: '#f1f1fa', accent: '#7a7dd0', shape: 'bars' } },
  coverMedia: { alt: 'abstract waves in rose and plum', art: { w: 1800, h: 1012, ink: '#6a3a80', paper: '#faf1f4', accent: '#bd5a78', shape: 'wave' } },
  inline: { alt: 'small grid of coloured tiles', art: { w: 800, h: 500, ink: '#2c5a8c', paper: '#f2f6fb', accent: '#b07a1e', shape: 'grid' } },
  wide: { alt: 'very wide landscape of layered waves, 2400 pixels source', art: { w: 2400, h: 1000, ink: '#24633a', paper: '#f1f8f3', accent: '#728a50', shape: 'wave' } },
  full: { alt: 'full-width band of tall bars', art: { w: 2000, h: 700, ink: '#8a3f25', paper: '#fbf4f1', accent: '#bd6a4a', shape: 'bars' } },
  portrait: { alt: 'portrait composition of two circles', art: { w: 900, h: 1200, ink: '#4a5d2c', paper: '#f5f7f0', accent: '#3a8d7f', shape: 'circles' } },
  poster: { alt: 'video poster with soft circles', art: { w: 1280, h: 720, ink: '#111214', paper: '#2b2e35', accent: '#7c86ff', shape: 'circles' } },
} as const satisfies Record<string, { alt: string; art: Art }>

type ImageKey = keyof typeof IMAGES

// ---------------------------------------------------------------- Article bodies

function writingContent(): Post['content'] {
  return root([
    p(
      'This article exists to test how text looks. It uses ',
      b('bold'),
      ', ',
      i('italic'),
      ' and ',
      bi('bold italic'),
      ' text, plus an ',
      link('https://developer.mozilla.org/en-US/docs/Web/HTML', 'external link that opens in a new tab', true),
      ' and an ',
      link(`/post/${SLUGS.code}`, 'internal link to the code showcase'),
      '.',
    ),
    p(
      'A second paragraph checks line length and rhythm. Reading on screens is easier when lines are not too long, paragraphs are short and there is enough space between them. This sentence is deliberately long so that it wraps across several lines on a desktop screen and many more on a phone.',
    ),
    h('h2', 'Headings at every level'),
    p('Each heading below should appear in the "On this page" list and get a link icon on hover.'),
    h('h3', 'A third-level heading'),
    p('Third-level headings are indented in the table of contents.'),
    h('h4', 'A fourth-level heading'),
    p('Fourth-level headings appear in the article but not in the table of contents.'),
    h('h2', 'Lists'),
    p('A bullet list:'),
    list(false, ['First item', [t('Second item with '), b('bold'), t(' text')], 'Third item that is long enough to wrap onto a second line on a small screen, to check the hanging indent']),
    p('A numbered list with a nested bullet list:'),
    list(true, [
      'Measure the problem',
      { text: 'Try a fix', children: ['Change one thing at a time', 'Write down what you changed'], ordered: false },
      'Measure again',
    ]),
    h('h2', 'Quotes and callouts'),
    quote('Simplicity is prerequisite for reliability.', t(' Edsger W. Dijkstra', ITALIC)),
    callout('note', p('A ', b('note'), ' callout for neutral side information.')),
    callout('tip', p('A ', b('tip'), ' callout. It can hold a list:'), list(false, ['Keep it short', 'One idea per callout'])),
    callout('warning', p('A ', b('warning'), ' callout for things that can go wrong. It can contain ', link('https://example.com', 'a link'), ' too.')),
    callout('definition', p(b('Idempotent'), ': an operation that gives the same result no matter how many times you run it.')),
    h('h2', 'Key takeaways'),
    takeaways(
      'Text styles: bold, italic, bold italic and links all render.',
      'Headings h2 and h3 feed the table of contents.',
      'Lists can nest, and callouts come in four variants.',
    ),
    p('The sources for this article are listed below the tags.'),
  ]) as unknown as Post['content']
}

function codeContent(): Post['content'] {
  return root([
    p('Every block below uses the server-side highlighter. Check the colours in light and dark mode, the language label, the copy button and the highlighted lines.'),
    h('h2', 'TypeScript with a file name'),
    p('Lines 3 and 7 to 8 are highlighted.'),
    code(
      'ts',
      `type Entry<V> = { key: string; value: V }

export class HashMap<V> {
  private buckets: Entry<V>[][] = Array.from({ length: 8 }, () => [])

  set(key: string, value: V): void {
    const bucket = this.buckets[this.index(key)]
    const found = bucket.find((e) => e.key === key)
    if (found) found.value = value
    else bucket.push({ key, value })
  }

  private index(key: string): number {
    let hash = 0
    for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
    return hash % this.buckets.length
  }
}`,
      'lib/hashMap.ts',
      [3, 7, 8],
    ),
    h('h2', 'Shell'),
    code('bash', `# Deploy is a git push; the server does the rest
git push origin main
curl -fsS https://blog.kartikthakur.dev/api/health && echo "healthy"`),
    h('h2', 'Python'),
    code(
      'python',
      `from functools import lru_cache

@lru_cache(maxsize=None)
def fib(n: int) -> int:
    """Return the n-th Fibonacci number."""
    return n if n < 2 else fib(n - 1) + fib(n - 2)

print([fib(i) for i in range(10)])`,
      'fib.py',
    ),
    h('h2', 'SQL'),
    code(
      'sql',
      `SELECT c.name, count(p.id) AS articles
FROM categories c
LEFT JOIN posts p ON p.category_id = c.id AND p._status = 'published'
GROUP BY c.name
ORDER BY articles DESC;`,
    ),
    h('h2', 'JSON and YAML'),
    code('json', `{\n  "name": "blog",\n  "private": true,\n  "scripts": { "dev": "next dev", "build": "next build" }\n}`, 'package.json'),
    code('yaml', `jobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npm ci && npm test`, '.github/workflows/ci.yml'),
    h('h2', 'A diff'),
    code('diff', `- max_memory_restart: '700M'\n+ max_memory_restart: '600M'\n  exec_mode: 'fork'`),
    h('h2', 'A very long line'),
    p('This block should scroll sideways instead of breaking the page layout.'),
    code(
      'js',
      `const veryLongLine = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliett', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa'].map((word, index) => \`\${index}:\${word.toUpperCase()}\`).join(' | ')`,
    ),
    h('h2', 'Plain text'),
    code('text', `No highlighting here.\n    Indentation is kept.\nTabs	and   spaces too.`),
    callout('tip', p('Use the copy button on any block and paste it somewhere to check that the copied text matches exactly.')),
  ]) as unknown as Post['content']
}

function mediaContent(img: Record<ImageKey, number | string>): Post['content'] {
  return root([
    p('This article tests every way an image or video can appear. Every image here was generated by the showcase script and uploaded through the normal media pipeline: one WebP file, at most 1600 pixels wide, with metadata removed.'),
    h('h2', 'Inline image with a caption'),
    p('An image inserted with the editor\'s upload button:'),
    upload(img.inline, 'An inline upload with a caption.'),
    h('h2', 'Figures in three sizes'),
    p('The same figure block in its inline, wide and full-width sizes.'),
    figure(img.portrait, 'inline', 'Inline figure: a portrait image (900 × 1200 source).'),
    figure(img.wide, 'wide', 'Wide figure: the source is 2400 pixels wide, the stored file is at most 1600.'),
    figure(img.full, 'full', 'Full-width figure.'),
    h('h2', 'YouTube video'),
    p('The video loads only after you click it (privacy-friendly embed). Until then, the poster image is shown.'),
    youtube('dQw4w9WgXcQ', 'Showcase video', img.poster),
    p('Text after the video, to check spacing around embeds.'),
    takeaways('Images open from /media/ on this site.', 'No image is wider than 1600 pixels.', 'Videos load only on click.'),
  ]) as unknown as Post['content']
}

// ---------------------------------------------------------------- Run

const run = async (): Promise<void> => {
  const payload = await getPayload({ config: await config })
  const find = async <C extends 'posts' | 'media' | 'tags' | 'categories'>(collection: C, where: Record<string, unknown>) =>
    (await payload.find({ collection, where: where as never, limit: 50, depth: 0, draft: collection === 'posts', overrideAccess: true, context })).docs

  if (process.env.SHOWCASE_REMOVE === '1') {
    for (const slug of Object.values(SLUGS)) {
      for (const doc of await find('posts', { slug: { equals: slug } })) {
        await payload.delete({ collection: 'posts', id: doc.id, overrideAccess: true, context })
        payload.logger.info(`seed:showcase: deleted post ${slug}`)
      }
    }
    for (const doc of await find('media', { alt: { like: ALT_PREFIX } })) {
      if (!String((doc as { alt?: string }).alt ?? '').startsWith(ALT_PREFIX)) continue
      await payload.delete({ collection: 'media', id: doc.id, overrideAccess: true, context })
      payload.logger.info(`seed:showcase: deleted image ${doc.id}`)
    }
    for (const doc of await find('tags', { slug: { equals: TAG.slug } })) {
      await payload.delete({ collection: 'tags', id: doc.id, overrideAccess: true, context })
    }
    payload.logger.info('seed:showcase: removed. Clear the page cache and reload the app.')
    await payload.destroy()
    return
  }

  const category = async (slug: string) => {
    const doc = (await find('categories', { slug: { equals: slug } }))[0]
    if (!doc) throw new Error(`Category "${slug}" not found. Run the category seed first.`)
    return doc.id
  }

  const tag = (await find('tags', { slug: { equals: TAG.slug } }))[0] ?? (await payload.create({ collection: 'tags', data: TAG, overrideAccess: true, context }))

  // Images: reuse by alt text so an interrupted run does not upload duplicates.
  const img = {} as Record<ImageKey, number | string>
  for (const [key, def] of Object.entries(IMAGES) as Array<[ImageKey, (typeof IMAGES)[ImageKey]]>) {
    const alt = `${ALT_PREFIX}${def.alt}`
    const existing = (await find('media', { alt: { equals: alt } }))[0]
    if (existing) {
      img[key] = existing.id
      continue
    }
    const data = await art(def.art)
    const doc = await payload.create({
      collection: 'media',
      data: { alt, license: 'own-work', credit: 'Generated by seed:showcase' },
      file: { data, mimetype: 'image/png', name: `showcase-${key}.png`, size: data.length },
      overrideAccess: true,
      context,
    })
    img[key] = doc.id
    payload.logger.info(`seed:showcase: uploaded image ${key}`)
  }

  const now = Date.now()
  const articles = [
    {
      slug: SLUGS.writing,
      title: 'Showcase: writing and formatting',
      excerpt: 'Headings, text styles, links, lists, quotes, all four callouts, key takeaways and sources in one article.',
      category: 'technology-computing',
      cover: img.coverWriting,
      content: writingContent(),
      featured: true,
      sources: [
        { label: 'MDN Web Docs: HTML', url: 'https://developer.mozilla.org/en-US/docs/Web/HTML', note: 'Reference for HTML elements.' },
        { label: 'Butterick’s Practical Typography', url: 'https://practicaltypography.com/' },
      ],
      publishedAt: new Date(now - 2 * 60_000).toISOString(),
    },
    {
      slug: SLUGS.code,
      title: 'Showcase: code blocks',
      excerpt: 'Syntax highlighting in nine languages, file names, highlighted lines, a long line that scrolls and plain text.',
      category: 'technology-computing',
      cover: img.coverCode,
      content: codeContent(),
      featured: false,
      sources: [],
      publishedAt: new Date(now - 60_000).toISOString(),
    },
    {
      slug: SLUGS.media,
      title: 'Showcase: images and video',
      excerpt: 'Inline images with captions, figures in three sizes, a large source image and a click-to-load YouTube video.',
      category: 'science-discovery',
      cover: img.coverMedia,
      content: mediaContent(img),
      featured: false,
      sources: [],
      publishedAt: new Date(now).toISOString(),
    },
  ]

  const ids: Record<string, number | string> = {}
  for (const a of articles) {
    const existing = (await find('posts', { slug: { equals: a.slug } }))[0]
    if (existing) {
      ids[a.slug] = existing.id
      payload.logger.info(`seed:showcase: ${a.slug} already exists (remove first to recreate)`)
      continue
    }
    const doc = await payload.create({
      collection: 'posts',
      data: {
        title: a.title,
        slug: a.slug,
        excerpt: a.excerpt,
        content: a.content,
        coverImage: a.cover,
        category: await category(a.category),
        tags: [tag.id],
        featured: a.featured,
        demo: true,
        sources: a.sources,
        publishedAt: a.publishedAt,
        _status: 'published',
      } as never,
      overrideAccess: true,
      context,
    })
    ids[a.slug] = doc.id
    payload.logger.info(`seed:showcase: created ${a.slug}`)
  }

  // Each article lists the other two as related posts.
  for (const a of articles) {
    const others = articles.filter((o) => o.slug !== a.slug).map((o) => ids[o.slug])
    await payload.update({
      collection: 'posts',
      id: ids[a.slug]!,
      data: { relatedPosts: others, _status: 'published' } as never,
      overrideAccess: true,
      context,
    })
  }

  payload.logger.info('seed:showcase: done. Clear the page cache and reload the app to see the articles.')
  await payload.destroy()
}

// Top-level await: `payload run` exits as soon as the import resolves, so finish the work first.
try {
  await run()
} catch (error) {
  console.error('seed:showcase failed:', error)
  process.exit(1)
}
