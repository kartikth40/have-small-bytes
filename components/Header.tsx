import Link from 'next/link'
import { Suspense } from 'react'
import { getCategoryTree, getFeatures, type CategoryNode } from '@/lib/cal'
import { BRAND } from '@/lib/brand'
import styles from '@/styles/ui/header.module.scss'
import { HeaderEffects } from './HeaderEffects'
import { ReaderMenu } from './ReaderMenu'
import { SearchShortcut } from './SearchShortcut'
import { ThemeToggle } from './ThemeToggle'
import { DesktopNav } from './nav/DesktopNav'
import { HeaderSearch, HeaderSearchWithQuery } from './nav/HeaderSearch'
import { MobileNav } from './nav/MobileNav'
import type { NavCategory } from './nav/TopicsList'

/**
 * Sticky 56 px header with a translucent blurred background.
 * Left: monogram, name and a muted "Blog" label, then (from 1024 px) Home and the Topics popover.
 * Right: command-bar search field (`/` focuses it), theme toggle, reader menu, and below
 * 1024 px the menu button that opens the drawer. Categories are read here and passed to the client
 * nav components as plain data.
 */
export async function Header() {
  const features = await getFeatures()
  let tree: CategoryNode[] = []
  try {
    tree = await getCategoryTree()
  } catch {
    // Navigation must never take the whole page down; render without categories.
    tree = []
  }

  const categories: NavCategory[] = tree.map((category) => ({
    name: category.name,
    slug: category.slug,
    color: category.color,
    icon: category.icon,
    children: category.children.map((child) => ({
      name: child.name,
      slug: child.slug,
      color: child.color,
      icon: child.icon,
    })),
  }))

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link href="/" className={styles.brand} aria-label={`${BRAND.name}, home`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- small local logo, no optimizer */}
          <img src={BRAND.logo} width={24} height={24} alt="" className={styles.brandMark} />
          <span className={styles.brandName}>{BRAND.name}</span>
          <span className={styles.brandSub} aria-hidden="true">
            Blog
          </span>
        </Link>

        <DesktopNav categories={categories} />

        <div className={styles.actions}>
          <Suspense fallback={<HeaderSearch />}>
            <HeaderSearchWithQuery />
          </Suspense>
          <ThemeToggle />
          {features.readers ? <ReaderMenu notifications={features.notifications} /> : null}
          <MobileNav categories={categories} />
        </div>
      </div>
      <HeaderEffects />
      <SearchShortcut />
    </header>
  )
}
