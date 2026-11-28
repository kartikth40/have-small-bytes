import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CategoryListing, categoryMetadata } from '@/components/CategoryListing'
import { parsePageParam } from '@/lib/pagination'

type Props = { params: Promise<{ slug: string; n: string }> }

export const generateStaticParams = () => []
export const dynamicParams = true
export const revalidate = 3600

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, n } = await params
  const page = parsePageParam(n)
  if (page === null) return {}
  return categoryMetadata(slug, page)
}

export default async function CategoryPagedPage({ params }: Props) {
  const { slug, n } = await params
  const page = parsePageParam(n)
  if (page === null) notFound()
  return <CategoryListing slug={slug} page={page} />
}
