import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { BRAND } from '@/lib/brand'
import styles from '@/styles/ui/pages/auth.module.scss'

/** Centred 400 px auth card with the monogram, the page's single h1 and a one-line subtitle. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <div className={styles.header}>
          <Link href="/" className={styles.logo} aria-label={`${BRAND.name} home`}>
            <Image src={BRAND.logo} alt="" width={32} height={32} priority />
          </Link>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  )
}
