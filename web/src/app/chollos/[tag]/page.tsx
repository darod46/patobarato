import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { HashtagClient } from '../../../components/HashtagClient'
import { PageFaq, PageIntro } from '../../../components/PageIntro'
import { GuideLinks, RelatedGuides } from '../../../components/RelatedGuides'
import { fetchCategories } from '../../../lib/categories-data'
import { toCardDeals } from '../../../lib/card-deal'
import { fetchDeals, fetchHashtagCount } from '../../../lib/deals'
import { fetchEvents } from '../../../lib/events-data'
import { guidesForCategory } from '../../../lib/guides'
import { fetchGuides } from '../../../lib/guides-data'
import { ANNOUNCE_WINDOW_DAYS, nextEvent } from '../../../lib/events'
import { optional } from '../../../lib/optional'
import { defaultH1, fetchPageCopy } from '../../../lib/page-copy'
import { breadcrumbJsonLd, jsonLdScript, listingMetadata } from '../../../lib/seo'
import { storeFromSlug } from '../../../lib/stores'
import { getSupabase } from '../../../lib/supabase'
import { parseTagParam, tagPath } from '../../../lib/urls'

// Listings are regenerated at most every 60 s.
export const revalidate = 600

// Nothing is prerendered at build time; an empty list still enables on-demand ISR caching.
export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ tag: string }> }

// Shared by generateMetadata and the page within one request. Null means 404.
// The deals are the primary read: a failure throws (Next keeps the last ISR version), never 404/noindex.
const loadTag = cache(async (param: string) => {
  // Depending on the Next.js version the param arrives decoded or still percent-encoded.
  const tag = parseTagParam(param)
  if (!tag) return null
  // #amazon, #aliexpress… are stores, not categories: their page is the store's (one URL per listing).
  const store = storeFromSlug(tag)
  if (store) permanentRedirect(`/tiendas/${store}`)
  const client = getSupabase()
  const [page, hashtagCount, copyRead] = await Promise.all([
    fetchDeals(client, { tag, page: 0 }),
    // The count only feeds the copy and indexing; on failure fall back to the deals fetched.
    fetchHashtagCount(client, tag).catch(() => null),
    optional('chollos-tag', () => fetchPageCopy(client, 'category', tag)),
  ])
  if (page.deals.length === 0) return null
  const count = hashtagCount ?? page.deals.length
  // A failed copy read (undefined) is not "no copy": the DB did not answer, so it never makes the page noindex.
  const copyFailed = copyRead === undefined
  const copy = copyRead ?? null
  return { tag, page, count, copy, copyFailed }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await loadTag((await params).tag)
  if (!data) notFound()
  return listingMetadata({
    kind: 'category',
    slug: data.tag,
    path: tagPath(data.tag),
    copy: data.copy,
    values: { deals: data.count },
    // Only real categories are indexed: those with an editorial copy. Promo or channel hashtags (#blackfriday,
    // #pub, #oferton…) list deals but are noindex. A failed copy read keeps the page indexable.
    indexable: data.copyFailed || data.copy !== null,
    fallbackDescription: `Los últimos chollos de #${data.tag} en Amazon, cazados por PatoBarato con su precio, el precio anterior y el cupón si lo hay.`,
  })
}

export default async function HashtagPage({ params }: Props) {
  const data = await loadTag((await params).tag)
  if (!data) notFound()
  // Chips and the next event are optional: the listing still renders if they fail.
  const [tags, events, guides] = await Promise.all([
    fetchCategories(getSupabase()).catch(() => []),
    optional('chollos-tag', () => fetchEvents(getSupabase())),
    optional('chollos-tag', () => fetchGuides(getSupabase())),
  ])
  const related = guidesForCategory(guides ?? [], data.tag)
  const crumbs = breadcrumbJsonLd([
    { name: 'Inicio', path: '/' },
    { name: `#${data.tag}`, path: tagPath(data.tag) },
  ])
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(crumbs)} />
      <HashtagClient
        tag={data.tag}
        now={new Date().toISOString()}
        initialDeals={{ q: '', tag: data.tag, hasMore: data.page.hasMore, deals: toCardDeals(data.page.deals) }}
        initialTags={tags.map((h) => h.tag)}
        intro={
          <>
            <PageIntro
              h1={data.copy?.h1 ?? defaultH1('category', data.tag)}
              copy={data.copy}
              values={{ deals: data.count }}
              nextEvent={events ? nextEvent(new Date(), events, ANNOUNCE_WINDOW_DAYS) : null}
            />
            <GuideLinks guides={related} />
          </>
        }
        faq={
          <>
            <RelatedGuides guides={related} />
            <PageFaq faq={data.copy?.faq} copy={data.copy} values={{ deals: data.count }} />
          </>
        }
      />
    </>
  )
}
