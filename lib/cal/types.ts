/**
 * Content_Access_Layer public DTO types.
 * All dates are ISO 8601 strings (unstable_cache serialises to JSON, spike R-2).
 * None of these types may carry private fields (2.14, 10.16, 11.7).
 *
 * Types only: the guard import below is erased from consumers that use `import type`.
 */
import 'server-only'

import type { CategoryColor } from '../categoryColors'
import type { CategoryIconName } from '../categoryIcons'
import type { PublicProfile } from '../readerProfile'

export type Page<T> = { items: T[]; page: number; totalPages: number; totalDocs: number }

export type MediaView = {
  id: string
  src: string
  width: number | null
  height: number | null
  alt: string
  caption: string | null
  decorative: boolean
}

export type CategoryView = {
  id: string
  slug: string
  name: string
  shortName: string | null
  description: string | null
  parentId: string | null
  order: number
  /** Palette name for badges; always set (falls back to a slug-derived pick). */
  color: CategoryColor
  /** Icon name (lib/categoryIcons.ts); always set (falls back to 'hash'). */
  icon: CategoryIconName
}

export type CategoryNode = CategoryView & { children: CategoryView[] }

export type TagView = {
  id: string
  slug: string
  name: string
  description: string | null
}

/** Name, bio, avatar and website only. No email, no social. */
export type AuthorView = {
  name: string
  bio?: string
  avatar?: MediaView
  website?: string
}

export type SourceView = { label: string; url: string; note: string | null }

export type PostCard = {
  id: string
  slug: string
  title: string
  excerpt: string | null
  publishedAt: string | null
  readingTime: number
  category: CategoryView | null
  cover: MediaView | null
  /** Demo / sample article (Posts `demo` checkbox): shown with a notice, hidden unless SHOW_DEMO_POSTS. */
  demo: boolean
}

export type PostView = PostCard & {
  /** Lexical editor state (JSON). Opaque to the DTO layer. */
  content: unknown
  tags: TagView[]
  featured: boolean
  updatedAt: string | null
  relatedPostIds: string[]
  sources: SourceView[]
  seo: { metaTitle: string | null; metaDescription: string | null; image: MediaView | null }
}

/**
 * Public comment author data: displayName and avatarId only (10.16).
 * `deleted`: a top-level comment removed by its author while it still had replies. It keeps its place
 * in the thread with an empty body and an anonymous author.
 */
export type CommentView = {
  id: string
  postId: string
  parentId: string | null
  body: string
  createdAt: string
  editedAt: string | null
  deleted: boolean
  /** `isAuthor`: the Editor marked this Reader as the blog author (public "Author" badge). */
  /** `profile`: public hover-card data (lib/readerProfile.ts); null for deleted comments and accounts. */
  author: { displayName: string; avatarId: string | null; isAuthor: boolean; profile: PublicProfile | null }
}

export type CategoryDetail = {
  category: CategoryView
  /** Root category first, current category last. */
  breadcrumbs: CategoryView[]
  /** The category id followed by its descendants' ids. */
  descendantIds: string[]
}

export type TagDetail = TagView & { publishedCount: number }

export type HomeView = {
  lead: PostCard | null
  secondary: PostCard[]
  sections: { category: CategoryView; posts: PostCard[] }[]
}

/** `comments` excludes deleted placeholders. */
export type PostStatsView = { views: number; shares: number; likes: number; comments: number }

export type SiteSettingsView = {
  siteTitle: string
  tagline: string | null
  defaultOgImage: MediaView | null
  socialLinks: { platform: string; url: string }[]
  /** "Buy me a coffee" link (https) and the places it is switched on. `url` null hides it everywhere. */
  support: { url: string | null; article: boolean; footer: boolean; panel: boolean }
}

/** One sitemap row. The route builds the absolute URL from the slug. */
export type SitemapEntry = { slug: string; lastModified: string | null }

export type SitemapData = {
  posts: SitemapEntry[]
  categories: SitemapEntry[]
  tags: SitemapEntry[]
}
