'use client'

import Link from 'next/link'
import { CategoryDot } from '@/components/ui/CategoryDot'
import styles from '@/styles/ui/header.module.scss'

/** Plain serialisable category data the server Header passes to the client nav components. */
export type NavCategory = {
  name: string
  slug: string
  color: string
  icon: string
  children: { name: string; slug: string; color: string; icon: string }[]
}

const categoryHref = (slug: string) => `/category/${slug}`

/** True when the pathname is a category page inside the given category list. */
export function isCategoryPath(pathname: string): boolean {
  return pathname.startsWith('/category/')
}

/**
 * Categories (each with its colour dot, children nested beneath in smaller text) followed by the
 * "All articles" link. Shared by the desktop Topics panel and the mobile drawer.
 */
export function TopicsList({
  categories,
  pathname,
  onNavigate,
}: {
  categories: NavCategory[]
  pathname: string
  onNavigate: () => void
}) {
  return (
    <>
      <ul className={styles.groups}>
        {categories.map((category) => {
          const href = categoryHref(category.slug)
          return (
            <li key={category.slug} className={styles.group}>
              <Link
                href={href}
                className={styles.topLink}
                aria-current={pathname === href ? 'page' : undefined}
                onClick={onNavigate}
              >
                <CategoryDot color={category.color} slug={category.slug} icon={category.icon} />
                {category.name}
              </Link>
              {category.children.length > 0 ? (
                <ul className={styles.children}>
                  {category.children.map((child) => {
                    const childHref = categoryHref(child.slug)
                    return (
                      <li key={child.slug}>
                        <Link
                          href={childHref}
                          className={styles.childLink}
                          aria-current={pathname === childHref ? 'page' : undefined}
                          onClick={onNavigate}
                        >
                          <CategoryDot color={child.color} slug={child.slug} icon={child.icon} />
                          {child.name}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </li>
          )
        })}
      </ul>
      <Link
        href="/page/1"
        className={styles.allLink}
        aria-current={pathname.startsWith('/page/') ? 'page' : undefined}
        onClick={onNavigate}
      >
        All articles <span aria-hidden="true">→</span>
      </Link>
    </>
  )
}
