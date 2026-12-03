import { ArrowRight } from 'lucide-react'
import { joinNames } from '../lib/text'
import type { GuideSummary } from '../lib/types'
import { GuideTile } from './GuideTile'
import { LatestGuideBanner } from './LatestGuideBanner'

type Props = {
  /** Newest published guides, newest first: the first one is the banner, the next three the cards. */
  guides: GuideSummary[]
  /** Store display names for the intro line; Amazon when empty. */
  storeNames: string[]
  now: Date
}

const LINK =
  'inline-flex items-center gap-1.5 font-semibold text-primary hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

/**
 * Top of the home: the page's h1 and a one-line intro, the newest guide as a large banner and the next three
 * as cards (a swipeable row on mobile, three columns from md). Without guides only the intro renders.
 */
export function HomeGuides({ guides, storeNames, now }: Props) {
  const [latest, ...rest] = guides
  const more = rest.slice(0, 3)
  return (
    <div className="pt-6 md:pt-10">
      <div className="mx-auto max-w-[1200px] px-4 pb-5 md:px-8 md:pb-6">
        <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink md:text-[32px]">
          Guías de compra, chollos y cupones
        </h1>
        <p className="mt-1.5 text-muted">
          {`Productos comparados y ofertas de ${joinNames(storeNames.length > 0 ? storeNames : ['Amazon'])}. Sin registros ni spam.`}
        </p>
      </div>
      {latest && <LatestGuideBanner guide={latest} now={now} priority className="pb-6 md:pb-8" />}
      {more.length > 0 && (
        <section aria-labelledby="mas-guias" className="mx-auto max-w-[1200px] px-4 md:px-8">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="mas-guias" className="font-display text-xl font-bold tracking-[-0.02em] md:text-2xl">
              Más guías recientes
            </h2>
            <a href="/guias" className={`${LINK} shrink-0 text-sm md:text-base`}>
              Ver todas las guías
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
          <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 md:pb-0">
            {more.map((g) => (
              <li key={g.slug} className="w-[78%] shrink-0 snap-start sm:w-[45%] md:w-auto">
                <GuideTile guide={g} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
