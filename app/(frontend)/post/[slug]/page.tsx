import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { ArticleView } from '@/components/ArticleView'
import { JsonLd } from '@/components/JsonLd'
import {
  getAuthor,
  getComments,
  getFeatures,
  getPostBySlug,
  getPostStats,
  getRelatedPosts,
  getSiteSettings,
} from '@/lib/cal'
import { config } from '@/lib/config'
import { blogPostingLd, breadcrumbLd } from '@/lib/jsonld'
import { articleMetadata } from '@/lib/metadata'

export const revalidate = 3600
export const dynamicParams = true
export const generateStaticParams = () => []

type Props = { params: Promise<{ slug: string }> }

const pathFor = (slug: string) => `/post/${encodeURIComponent(slug)}`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const post = await getPostBySlug(slug)
  if (!post) return { title: 'Not found', robots: { index: false, follow: false } }
  const site = await getSiteSettings()
  return articleMetadata(post, pathFor(post.slug), {
    siteDefaultImage: site.defaultOgImage,
    siteName: site.siteTitle,
  })
}

export default async function PostPage({ params }: Props) {
  const { slug } = await params
  const post = await getPostBySlug(slug)
  if (!post) notFound()

  const [stats, related, author, site, features] = await Promise.all([
    getPostStats(post.id),
    getRelatedPosts(post),
    getAuthor(),
    getSiteSettings(),
    getFeatures(),
  ])

  const path = pathFor(post.slug)

  let posting: Record<string, unknown> | null = null
  try {
    posting = blogPostingLd({
      post,
      path,
      siteName: site.siteTitle,
      author,
      siteDefaultImage: site.defaultOgImage,
    })
  } catch {
    posting = null // no image or required field missing: omit rather than ship invalid JSON-LD
  }

  let breadcrumbs: Record<string, unknown> | null = null
  try {
    breadcrumbs = breadcrumbLd([
      { name: 'Home', path: '/' },
      ...(post.category ? [{ name: post.category.name, path: `/category/${encodeURIComponent(post.category.slug)}` }] : []),
      { name: post.title, path },
    ])
  } catch {
    breadcrumbs = null
  }

  return (
    <>
      {posting ? <JsonLd data={posting} /> : null}
      {breadcrumbs ? <JsonLd data={breadcrumbs} /> : null}
      <ArticleView
        post={post}
        stats={stats}
        author={author}
        related={related}
        interactions={{
          likes: features.likes,
          share: true,
          comments: features.comments
            ? { items: await getComments(post.id), maxLength: config.commentMaxLength }
            : undefined,
        }}
      />
    </>
  )
}
