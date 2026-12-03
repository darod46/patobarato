import type { Metadata } from 'next'
import { cache } from 'react'
import { GuidesIndex } from '../../components/GuidesIndex'
import { PageFaq, PageIntro } from '../../components/PageIntro'
import { GUIDES_PER_PAGE, guidesPageCount } from '../../lib/guides'
import { fetchGuides } from '../../lib/guides-data'
import { defaultH1, fetchPageCopy } from '../../lib/page-copy'
import { breadcrumbJsonLd, jsonLdScript, listingMetadata } from '../../lib/seo'
import { fetchStores } from '../../lib/stores-data'
import { getSupabase } from '../../lib/supabase'
import { optional } from '../../lib/optional'
import { primary } from '../../lib/primary'

// Regenerated at most every 5 min, like the home: guides go out at set times and must show up soon after.
export const revalidate = 300

// Shared by generateMetadata and the page within one request. Optional: a failure renders the default h1.
const loadCopy = cache(async () => (await optional('guias', () => fetchPageCopy(getSupabase(), 'static', 'guias'))) ?? null)

export async function generateMetadata(): Promise<Metadata> {
  return listingMetadata({
    kind: 'static',
    slug: 'guias',
    path: '/guias',
    copy: await loadCopy(),
    values: {},
    // Always indexable: with no guides the page keeps its copy and an honest message (spec §6).
    indexable: true,
    fallbackDescription: 'Guías de compra con productos comparados, sus precios revisados y los cupones que aplican, por PatoBarato.',
  })
}

export default async function GuidesPage() {
  // The guides are the primary read: at runtime a failure throws (Next keeps the last ISR version), never an
  // empty page; during the build it renders the honest empty state.
  const [found, stores, copy] = await Promise.all([
    primary('guias', () => fetchGuides(getSupabase())),
    optional('guias', () => fetchStores(getSupabase())),
    loadCopy(),
  ])
  const guides = found ?? []
  const crumbs = breadcrumbJsonLd([
    { name: 'Inicio', path: '/' },
    { name: 'Guías', path: '/guias' },
  ])
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(crumbs)} />
      <GuidesIndex
        guides={guides.slice(0, GUIDES_PER_PAGE)}
        page={1}
        pages={guidesPageCount(guides.length)}
        intro={<PageIntro h1={copy?.h1 ?? defaultH1('static', 'guias')} copy={copy} values={{}} />}
        faq={<PageFaq faq={copy?.faq} copy={copy} />}
        stores={(stores ?? []).map((s) => s.store)}
        year={new Date().getUTCFullYear()}
      />
    </>
  )
}
