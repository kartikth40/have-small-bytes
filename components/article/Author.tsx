import type { ReactNode } from 'react'

import type { AuthorView } from '@/lib/cal'
import styles from '@/styles/ui/pages/article.module.scss'

import { CmsImage } from '../CmsImage'
import { httpHref } from './format'

function initial(name: string) {
  return name.trim().charAt(0).toUpperCase()
}

function Avatar({ author, size }: { author: AuthorView; size: number }) {
  return author.avatar ? (
    <span className={`avatar ${styles.avatar}`} style={{ width: size, height: size }}>
      <CmsImage image={{ ...author.avatar, width: size * 2, height: size * 2, decorative: true }} />
    </span>
  ) : (
    <span className={`avatar ${styles.avatar}`} style={{ width: size, height: size }} aria-hidden="true">
      {initial(author.name)}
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
