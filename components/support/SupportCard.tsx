import { getSiteSettings } from '@/lib/cal'
import styles from '@/styles/ui/support.module.scss'

import { CoffeeIcon, SupportLink, type SupportLocation } from './SupportLink'

/**
 * Lines for the end-of-article card. The blog covers very different topics (fun, serious, deep),
 * so none of them promise to "save time". One is picked per post (stable: same post, same line).
 */
const LINES: readonly { title: string; body: string }[] = [
  { title: 'Enjoyed the read?', body: 'If this one stayed with you for a bit, a coffee keeps the next one brewing.' },
  { title: 'Thanks for reading till the end', body: 'These posts run on curiosity and caffeine. You can top up the second one.' },
  { title: 'Liked this one?', body: 'Fun, deep or somewhere in between, every post here starts with a cup of coffee.' },
  { title: 'Made it this far?', body: "That means a lot. If you'd like, buy me a coffee and I'll keep writing." },
]

function lineFor(postId: string): (typeof LINES)[number] {
  let hash = 0
  for (const ch of postId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return LINES[hash % LINES.length]
}

/**
 * End-of-article card: a short line and the "Buy me a coffee" button. Server component; renders
 * nothing when the link is empty, the article place is switched off, or settings cannot be read.
 * `data-support-card` lets the comments section below drop its divider (article.module.scss).
 */
export async function SupportCard({ postId }: { postId: string }) {
  const url = await getSupportUrl('article')
  if (!url) return null
  const line = lineFor(postId)

  return (
    <aside className={styles.card} aria-label="Support this blog" data-support-card="">
      <span className={styles.cardIcon} aria-hidden="true">
        <CoffeeIcon size={20} />
      </span>
      <div className={styles.cardText}>
        <p className={styles.cardTitle}>{line.title}</p>
        <p className={styles.cardBody}>{line.body}</p>
      </div>
      <SupportLink url={url} location="article" className={styles.button}>
        Buy me a coffee
      </SupportLink>
    </aside>
  )
}

/** The support URL when it is set and switched on for `place` (Site settings → Support), else null. */
export async function getSupportUrl(place: SupportLocation): Promise<string | null> {
  try {
    const { support } = await getSiteSettings()
    return support.url && support[place] ? support.url : null
  } catch {
    return null
  }
}
