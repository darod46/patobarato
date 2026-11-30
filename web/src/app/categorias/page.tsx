import type { Metadata } from 'next'
import { BookOpen, Tag } from 'lucide-react'
import { cache } from 'react'
import { Footer } from '../../components/Footer'
import { Header } from '../../components/Header'
import { PageFaq, PageIntro } from '../../components/PageIntro'
import { categoryCover, categoryLabel, listedCategories } from '../../lib/categories'
import { fetchHashtagCounts } from '../../lib/deals'
import { guidePath, guidesForCategory } from '../../lib/guides'
import { fetchGuides } from '../../lib/guides-data'
import { optional } from '../../lib/optional'
import { defaultH1, fetchPageCopies, fetchPageCopy } from '../../lib/page-copy'
import { primary } from '../../lib/primary'
import { breadcrumbJsonLd, jsonLdScript, listingMetadata } from '../../lib/seo'
import { getSupabase } from '../../lib/supabase'
import { countLabel } from '../../lib/text'
import type { GuideSummary, HashtagCount } from '../../lib/types'
import { tagPath } from '../../lib/urls'

// Regenerated at most every 10 min, like the other listings.
export const revalidate = 600

// The categories are the primary read (a runtime failure keeps the last ISR version); copy and guides are optional.
const loadCategories = cache(async () => {
  const found = await primary('categorias', async () => {
    const client = getSupabase()
    const [tags, copies] = await Promise.all([fetchHashtagCounts(client), fetchPageCopies(client, 'category')])
    return listedCategories(tags, copies)
  })
  return found ?? []
})
const loadCopy = cache(async () => (await optional('categorias', () => fetchPageCopy(getSupabase(), 'static', 'categorias'))) ?? null)

export async function generateMetadata(): Promise<Metadata> {
  const [categories, copy] = await Promise.all([loadCategories(), loadCopy()])
  return listingMetadata({
    kind: 'static',
    slug: 'categorias',
    path: '/categorias',
    copy,
    values: { deals: categories.reduce((sum, c) => sum + c.count, 0) || null },
    indexable: true,
    fallbackDescription: 'Todas las categorías de chollos de PatoBarato, con las ofertas activas y las guías de compra de cada una.',
  })
}

function CategoryCard({ category, guides }: { category: HashtagCount; guides: GuideSummary[] }) {
  const name = categoryLabel(category.tag)
  const cover = categoryCover(category.tag)
  return (
    <article className="flex h-full flex-col gap-4 rounded-2xl border border-line bg-card p-4 focus-within:border-primary hover:border-primary">
      <a
        href={tagPath(category.tag)}
        className="flex items-center gap-4 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        {cover ? (
          <img src={cover} alt="" width={640} height={640} loading="lazy" className="size-20 shrink-0 rounded-xl object-cover" />
        ) : (
          <span className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-surface text-primary">
            <Tag size={28} aria-hidden="true" />
          </span>
        )}
        <span className="flex flex-col">
          <h2 className="font-display text-lg font-bold text-ink">{name}</h2>
          <span className="text-sm text-muted">{countLabel(category.count, 'chollo', 'chollos')}</span>
        </span>
      </a>
      {guides.length > 0 && (
        <ul aria-label={`Guías de compra de ${name}`} className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
          {guides.map((g) => (
            <li key={g.slug}>
              <a
                href={guidePath(g.slug)}
                className="inline-flex items-start gap-2 font-medium text-primary hover:text-primary-hover hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <BookOpen size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                {g.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

export default async function CategoriesPage() {
  const [categories, copy, guides] = await Promise.all([
    loadCategories(),
    loadCopy(),
    optional('categorias', () => fetchGuides(getSupabase())),
  ])
  const values = { deals: categories.reduce((sum, c) => sum + c.count, 0) || null }
  const crumbs = breadcrumbJsonLd([
    { name: 'Inicio', path: '/' },
    { name: 'Categorías', path: '/categorias' },
  ])
  return (
    <div className="min-h-screen bg-card font-sans text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(crumbs)} />
      <Header />
      <main className="mx-auto max-w-[1200px] px-4 pt-24 pb-16 md:px-8 md:pt-32">
        <PageIntro h1={copy?.h1 ?? defaultH1('static', 'categorias')} copy={copy} values={values} />
        {categories.length > 0 ? (
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {categories.map((c) => (
              <li key={c.tag}>
                <CategoryCard category={c} guides={guidesForCategory(guides ?? [], c.tag)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-muted">Ahora mismo no hay categorías con chollos activos.</p>
        )}
        <PageFaq faq={copy?.faq} copy={copy} values={values} />
      </main>
      <Footer year={new Date().getUTCFullYear()} />
    </div>
  )
}
