import config from '@payload-config'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import { ArticleView } from '@/components/ArticleView'
import { LivePreviewRefresh } from '@/components/LivePreviewRefresh'
import { getPostForLivePreview } from '@/lib/cal'
import { config as env } from '@/lib/config'

// Always rendered per request; never cached (Requirement 4.10, design "no-store").
export const dynamic = 'force-dynamic'
export const revalidate = 0

export const metadata: Metadata = {
  title: 'Preview',
  robots: { index: false, follow: false },
}

type Props = { params: Promise<{ id: string }> }

/**
 * Preview of the latest saved draft, opened in a new tab from the Posts "Preview" button.
 * Editor session required; anyone else gets 404. LivePreviewRefresh reloads the page when the
 * admin tab that opened it saves again.
 */
export default async function LivePreviewPage({ params }: Props) {
  const { id } = await params

  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || user.collection !== 'users') notFound()

  const post = await getPostForLivePreview(id)
  if (!post) notFound()

  return (
    <main>
      <LivePreviewRefresh serverURL={env.siteUrl} />
      <ArticleView post={post} draft />
    </main>
  )
}
