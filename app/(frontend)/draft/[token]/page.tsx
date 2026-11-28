import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { ArticleView } from '@/components/ArticleView'
import { verify } from '@/lib/auth/previewToken'
import { getPostForPreview } from '@/lib/cal'

// Always rendered per request; never cached (Req 4.9, D-3: no draft-mode cookie).
export const dynamic = 'force-dynamic'
export const revalidate = 0

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

type Props = { params: Promise<{ token: string }> }

export default async function DraftPage({ params }: Props) {
  const { token } = await params
  const verified = verify(token)
  if (!verified) notFound()

  const post = await getPostForPreview(verified.postId)
  if (!post) notFound()

  return (
    <main>
      <ArticleView post={post} draft />
    </main>
  )
}
