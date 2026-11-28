import type { Metadata } from 'next'
import { Geist, Geist_Mono, Inter } from 'next/font/google'
import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import { BackToTopButton } from '@/components/BackToTopButton'
import { Analytics } from '@/components/Analytics'
import { ClientToastContainer } from '@/components/ClientToastContainer'
import { Footer } from '@/components/Footer'
import { Header } from '@/components/Header'
import { Providers } from '@/components/Providers'
import { ScrollToTop } from '@/components/ScrollToTop'
import { BRAND } from '@/lib/brand'
import { getFeatures } from '@/lib/cal'
import '@/styles/ui/tokens.css'
import '@/styles/ui/base.scss'
import '@/styles/ui/categories.scss'
import 'react-toastify/dist/ReactToastify.css'
// After the react-toastify stylesheet so the token-based toast overrides win.
import '@/styles/ui/toast.scss'

// --font-sans: UI and headings. --font-mono: code. --font-body: article body only (Inter).
const geist = Geist({ subsets: ['latin'], display: 'swap', variable: '--font-sans' })
const geistMono = Geist_Mono({ subsets: ['latin'], display: 'swap', variable: '--font-mono' })
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  style: ['normal', 'italic'],
  variable: '--font-body',
})

// openGraph.images is left unset on purpose: the 180 px logo is too small for social cards
// (1200×630). Article pages set their own image; add a site-default PNG to public/brand/ later.
export const metadata: Metadata = {
  title: { default: BRAND.name, template: `%s · ${BRAND.name}` },
  description: BRAND.description,
  applicationName: BRAND.name,
  icons: {
    icon: [
      { url: BRAND.favicon.ico, sizes: 'any' },
      { url: BRAND.favicon.svg, type: 'image/svg+xml' },
    ],
    apple: { url: BRAND.favicon.apple, sizes: '180x180', type: 'image/png' },
  },
  openGraph: {
    title: BRAND.name,
    description: BRAND.description,
    siteName: BRAND.name,
  },
}

// Google Analytics loads only when a well-formed measurement ID is configured (D-9).
const gaId = /^G-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_ID ?? '')
  ? process.env.NEXT_PUBLIC_GA_ID
  : undefined

// Render on request, never at build time: secrets and the database are absent during `next build`
// (lib/config.ts uses inert placeholders then), so prerendered HTML would bake in wrong values.
// Data is still cached through lib/cal (unstable_cache with tags) and revalidated on publish.
export const dynamic = 'force-dynamic'

export default async function FrontendLayout({ children }: { children: ReactNode }) {
  const features = await getFeatures()
  // Your own browsing (signed in to the admin: Payload session cookie) is left out of Analytics.
  const trackVisitor = gaId !== undefined && !(await cookies()).has('payload-token')
  return (
    // suppressHydrationWarning: /theme-init.js sets data-theme and the `js` class before React hydrates.
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Synchronous on purpose so the theme is set before first paint (no flash). */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme-init.js" />
      </head>
      <body suppressHydrationWarning>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        <Providers readers={features.readers}>
          <ScrollToTop />
          <Header />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <BackToTopButton />
          <ClientToastContainer />
          {/* Inside Providers so it can read the session (signed_in, pseudonymous user_id). */}
          {trackVisitor && gaId ? <Analytics gaId={gaId} readers={features.readers} /> : null}
        </Providers>
        <Footer />
      </body>
    </html>
  )
}
