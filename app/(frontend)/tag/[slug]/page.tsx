import type { Metadata } from 'next'
import { TagListing, tagMetadata } from '@/components/TagListing'

type Props = { params: Promise<{ slug: string }> }

export const generateStaticParams = () => []
export const dynamicParams = true
export const revalidate = 3600

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  return tagMetadata(slug, 1)
}

export default async function TagPage({ params }: Props) {
  const { slug } = await params
  return <TagListing slug={slug} page={1} />
}
