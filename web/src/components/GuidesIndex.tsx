import type { ReactNode } from 'react'
import { guidesPagePath } from '../lib/guides'
import type { GuideSummary } from '../lib/types'
import { Footer } from './Footer'
import { GuideTile } from './GuideTile'
import { Header } from './Header'
import { Pagination } from './Pagination'

type Props = {
  /** The guides of this page, newest first. */
  guides: GuideSummary[]
  page: number
  pages: number
  /** h1 and intro (page 1 has the editorial copy; later pages only an h1). */
  intro: ReactNode
  /** FAQ under the grid; page 1 only. */
  faq?: ReactNode
  stores: string[]
  /** Footer year, from the page's render time. */
  year: number
}

/** One page of the /guias listing: cover-and-title tiles in a grid and the page links. */
export function GuidesIndex({ guides, page, pages, intro, faq = null, stores, year }: Props) {
  return (
    <div className="min-h-screen bg-card font-sans text-ink">
      <Header />
      <main className="mx-auto max-w-[1200px] px-4 pt-24 pb-16 md:px-8 md:pt-32">
        {intro}
        {guides.length > 0 ? (
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {guides.map((g) => (
              <li key={g.slug}>
                <GuideTile guide={g} headingLevel={2} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-10 rounded-2xl border border-line bg-surface p-6 text-muted">Todavía no hay guías publicadas</p>
        )}
        <Pagination current={page} total={pages} pathFor={guidesPagePath} />
        {faq}
      </main>
      <Footer year={year} stores={stores} />
    </div>
  )
}
