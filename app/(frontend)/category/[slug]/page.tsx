import type { Metadata } from 'next'
import { CategoryListing, categoryMetadata } from '@/components/CategoryListing'

type Props = { params: Promise<{ slug: string }> }

export const generateStaticParams = () => []
export const dynamicParams = true
export const revalidate = 3600

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  return categoryMetadata(slug, 1)
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params
  return <CategoryListing slug={slug} page={1} />
}
