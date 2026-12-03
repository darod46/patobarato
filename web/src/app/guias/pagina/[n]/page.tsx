import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { cache } from 'react'
import { GuidesIndex } from '../../../../components/GuidesIndex'
import { GUIDES_PER_PAGE, guidesPageCount, guidesPagePath } from '../../../../lib/guides'
import { fetchGuides } from '../../../../lib/guides-data'
import { breadcrumbJsonLd, jsonLdScript, listingMetadata } from '../../../../lib/seo'
import { fetchStores } from '../../../../lib/stores-data'
import { getSupabase } from '../../../../lib/supabase'
import { optional } from '../../../../lib/optional'
import { primary } from '../../../../lib/primary'

// Same rhythm as /guias: a new guide moves every page by one.
export const revalidate = 300

// Nothing is prerendered at build time; an empty list still enables on-demand ISR caching.
export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ n: string }> }

/** Page number from the URL: only plain digits; anything else is a 404. */
function parsePage(raw: string): number {
  if (!/^\d{1,4}$/.test(raw)) notFound()
  return Number(raw)
}

const loadGuides = cache(() => primary('guias', () => fetchGuides(getSupabase())))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = parsePage((await params).n)
  const meta = listingMetadata({
    kind: 'static',
    slug: 'guias',
    path: guidesPagePath(page),
    copy: null,
    values: {},
    indexable: true,
    fallbackDescription: `Página ${page} de las guías de compra de PatoBarato: productos comparados, con sus características y los cupones que aplican.`,
  })
  const title = `Guías de compra · página ${page} · PatoBarato`
  return { ...meta, title, openGraph: { ...meta.openGraph, title }, twitter: { ...meta.twitter, title } }
}

export default async function GuidesPageN({ params }: Props) {
  const page = parsePage((await params).n)
  if (page <= 1) permanentRedirect('/guias')
  const [found, stores] = await Promise.all([loadGuides(), optional('guias', () => fetchStores(getSupabase()))])
  const guides = found ?? []
  const pages = guidesPageCount(guides.length)
  if (page > pages) notFound()
  const crumbs = breadcrumbJsonLd([
    { name: 'Inicio', path: '/' },
    { name: 'Guías', path: '/guias' },
    { name: `Página ${page}`, path: guidesPagePath(page) },
  ])
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(crumbs)} />
      <GuidesIndex
        guides={guides.slice((page - 1) * GUIDES_PER_PAGE, page * GUIDES_PER_PAGE)}
        page={page}
        pages={pages}
        intro={
          <h1 className="font-display text-2xl font-bold tracking-[-0.02em] md:text-[32px]">
            {`Guías de compra · página ${page}`}
          </h1>
        }
        stores={(stores ?? []).map((s) => s.store)}
        year={new Date().getUTCFullYear()}
      />
    </>
  )
}
