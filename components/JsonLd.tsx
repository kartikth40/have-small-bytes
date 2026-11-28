import { serializeJsonLd } from '@/lib/jsonld'

/** Renders one JSON-LD block. `<` is escaped so a value containing `</script>` cannot break out. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger -- React HTML-escapes script text children (quotes become &quot;), which corrupts JSON; the payload is escaped by serializeJsonLd
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  )
}
