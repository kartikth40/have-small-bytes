import type { ReactNode } from 'react'

import type { AuthorView } from '@/lib/cal'
import styles from '@/styles/ui/pages/article.module.scss'

import { AUTHOR_FALLBACK_SRC } from '@/lib/placeholders'

import { CmsImage } from '../CmsImage'
import { httpHref } from './format'

/** Author avatar; the site logo when there is none or it fails to load. */
function Avatar({ author, size }: { author: AuthorView; size: number }) {
  const image = author.avatar
    ? { ...author.avatar, width: size * 2, height: size * 2, decorative: true }
    : { src: AUTHOR_FALLBACK_SRC, width: size * 2, height: size * 2, alt: '', decorative: true }
  return (
    <span className={`avatar ${styles.avatar}`} style={{ width: size, height: size }}>
      <CmsImage image={image} fallbackSrc={AUTHOR_FALLBACK_SRC} />
    </span>
  )
}

function Wrapper({ href, className, children }: { href: string | null; className: string; children: ReactNode }) {
  if (!href) return <span className={className}>{children}</span>
  return (
    <a href={href} rel="noopener noreferrer" target="_blank" className={className}>
      {children}
    </a>
  )
}

/** Avatar (24 px) and name in the meta row. */
export function AuthorByline({ author }: { author: AuthorView }) {
  if (!author.name) return null
  return (
    <Wrapper href={httpHref(author.website)} className={styles.byline}>
      <Avatar author={author} size={24} />
      <span>{author.name}</span>
    </Wrapper>
  )
}
