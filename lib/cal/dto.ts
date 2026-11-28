/**
 * Single place deciding which fields are public (2.13, 13.7, 20.8).
 * Mappers build new objects from an explicit whitelist; they never spread input.
 * Inputs are structural so this file does not depend on generated Payload types.
 * Relationship fields may be populated objects or bare ids.
 */
import 'server-only'

import { resolveCategoryColor } from '../categoryColors'
import { resolveCategoryIcon } from '../categoryIcons'
import { mediaSrc } from '../mediaUrl'
import type {
  AuthorView,
  CategoryView,
  CommentView,
  MediaView,
  PostCard,
  PostView,
  SourceView,
  TagView,
} from './types'

type Id = string | number
type Ref<T> = Id | T | null | undefined
type DateLike = string | Date | null | undefined

export type MediaInput = {
  id: Id
  url?: string | null
  filename?: string | null
  width?: number | null
  height?: number | null
  alt?: string | null
  caption?: string | null
  decorative?: boolean | null
}

export type CategoryInput = {
  id: Id
  slug: string
  name: string
  shortName?: string | null
  description?: string | null
  parent?: Ref<{ id: Id }>
  order?: number | null
  color?: string | null
  icon?: string | null
}

export type TagInput = {
  id: Id
  slug: string
  name: string
  description?: string | null
}

export type UserInput = {
  name?: string | null
  bio?: string | null
  avatar?: Ref<MediaInput>
  website?: string | null
}

export type ReaderInput = {
  id?: Id
  displayName?: string | null
  avatarId?: string | null
  isAuthor?: boolean | null
}

export type CommentInput = {
  id: Id
  post: Ref<{ id: Id }>
  parent?: Ref<{ id: Id }>
  reader?: Ref<ReaderInput>
  body: string
  createdAt: DateLike
  editedAt?: DateLike
  deletedAt?: DateLike
}

export type PostInput = {
  id: Id
  slug: string
  title: string
  excerpt?: string | null
  content?: unknown
  coverImage?: Ref<MediaInput>
  category?: Ref<CategoryInput>
  tags?: Ref<TagInput>[] | null
  publishedAt?: DateLike
  updatedAt?: DateLike
  readingTime?: number | null
  featured?: boolean | null
  demo?: boolean | null
  relatedPosts?: Ref<{ id: Id }>[] | null
  sources?: { label: string; url: string; note?: string | null }[] | null
  seo?: {
    metaTitle?: string | null
    metaDescription?: string | null
    image?: Ref<MediaInput>
  } | null
}

const isObject = <T extends object>(v: Ref<T>): v is T => typeof v === 'object' && v !== null

const refId = (v: Ref<{ id: Id }>): string | null =>
  isObject(v) ? String(v.id) : v === null || v === undefined ? null : String(v)

export function toIso(value: DateLike): string | null {
  if (value === null || value === undefined || value === '') return null
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

export function toMediaView(input: Ref<MediaInput>): MediaView | null {
  if (!isObject(input)) return null
  // Never Payload's `/api/media/file/...` url: that path is behind the admin gate in production.
  const src = mediaSrc(input)
  if (!src) return null
  return {
    id: String(input.id),
    src,
    width: input.width ?? null,
    height: input.height ?? null,
    alt: input.alt ?? '',
    caption: input.caption ?? null,
    decorative: input.decorative === true,
  }
}

export function toCategoryView(input: Ref<CategoryInput>): CategoryView | null {
  if (!isObject(input)) return null
  return {
    id: String(input.id),
    slug: input.slug,
    name: input.name,
    shortName: input.shortName ?? null,
    description: input.description ?? null,
    parentId: refId(input.parent),
    order: input.order ?? 0,
    color: resolveCategoryColor(input.color, input.slug),
    icon: resolveCategoryIcon(input.icon),
  }
}

export function toTagView(input: Ref<TagInput>): TagView | null {
  if (!isObject(input)) return null
  return {
    id: String(input.id),
    slug: input.slug,
    name: input.name,
    description: input.description ?? null,
  }
}

/** Only name, bio, avatar and website (2.13). */
export function toAuthorView(input: UserInput): AuthorView {
  const view: AuthorView = { name: input.name ?? '' }
  if (input.bio) view.bio = input.bio
  const avatar = toMediaView(input.avatar)
  if (avatar) view.avatar = avatar
  if (input.website) view.website = input.website
  return view
}

export function toPostCard(input: PostInput): PostCard {
  return {
    id: String(input.id),
    slug: input.slug,
    title: input.title,
    excerpt: input.excerpt ?? null,
    publishedAt: toIso(input.publishedAt),
    readingTime: input.readingTime ?? 1,
    category: toCategoryView(input.category),
    cover: toMediaView(input.coverImage),
    demo: input.demo === true,
  }
}

export function toPostView(input: PostInput): PostView {
  const tags = (input.tags ?? []).map(toTagView).filter((t): t is TagView => t !== null)
  const related = (input.relatedPosts ?? [])
    .map(refId)
    .filter((id): id is string => id !== null)
  const sources: SourceView[] = (input.sources ?? []).map((s) => ({
    label: s.label,
    url: s.url,
    note: s.note ?? null,
  }))
  return {
    ...toPostCard(input),
    content: input.content ?? null,
    tags,
    featured: input.featured === true,
    updatedAt: toIso(input.updatedAt),
    relatedPostIds: related,
    sources,
    seo: {
      metaTitle: input.seo?.metaTitle ?? null,
      metaDescription: input.seo?.metaDescription ?? null,
      image: toMediaView(input.seo?.image),
    },
  }
}

/** Reader exposes displayName and avatarId only (10.16). */
export function toCommentView(input: CommentInput): CommentView {
  const reader = isObject(input.reader) ? input.reader : null
  const base = {
    id: String(input.id),
    postId: refId(input.post) ?? '',
    parentId: refId(input.parent),
    createdAt: toIso(input.createdAt) ?? '',
  }
  if (toIso(input.deletedAt) !== null) {
    return { ...base, body: '', editedAt: null, deleted: true, author: { displayName: 'Deleted', avatarId: null, isAuthor: false, profile: null } }
  }
  return {
    ...base,
    body: input.body,
    editedAt: toIso(input.editedAt),
    deleted: false,
    author: {
      displayName: reader?.displayName ?? 'Deleted reader',
      avatarId: reader?.avatarId ?? null,
      isAuthor: reader?.isAuthor === true,
      // Payload-document path: the profile card is filled by the SQL read (lib/cal/comments.ts) only.
      profile: null,
    },
  }
}
