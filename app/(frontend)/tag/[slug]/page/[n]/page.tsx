import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { TagListing, tagMetadata } from '@/components/TagListing'
import { parsePageParam } from '@/lib/pagination'

type Props = { params: Promise<{ slug: string; n: string }> }

export const generateStaticParams = () => []
export const dynamicParams = true
export const revalidate = 3600

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, n } = await params
  const page = parsePageParam(n)
  if (page === null) return {}
  return tagMetadata(slug, page)
}

export default async function TagPagedPage({ params }: Props) {
  const { slug, n } = await params
  const page = parsePageParam(n)
  if (page === null) notFound()
  return <TagListing slug={slug} page={page} />
}
