import { useEffect, useState, type ReactNode } from 'react'
import { useDeals, type DealsFetcher, type InitialDeals } from '../hooks/useDeals'
import type { DealSort } from '../lib/deals'
import type { StoreStats } from '../lib/stores-data'
import type { HashtagCount } from '../lib/types'
import { DealCard } from './DealCard'
import { DealCardSkeleton } from './DealCardSkeleton'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { HashtagChips } from './HashtagChips'
import { StoreChips } from './StoreChips'
import { SortSelector } from './SortSelector'

type Props = {
  q: string
  tag: string | null
  /** Store id filter; optional so callers without a store filter keep working. */
  store?: string | null
  /** Stores with data; the store chips show only with two or more. */
  stores?: StoreStats[]
  onStore?: (store: string | null) => void
  /** Listing order; without `onSort` the order cannot be changed from this feed. */
  sort?: DealSort
  onSort?: (sort: DealSort) => void
  /** Chips filter in place through this callback; without it they are links to the hashtag pages. */
  onTag?: (tag: string | null) => void
  onClear?: () => void
  /** Copy of the empty state (default: the filters message). */
  emptyMessage?: string
  /** Replaces the whole empty state (then `emptyMessage` and `onClear` are not used for it). */
  empty?: ReactNode
  fetchDeals: DealsFetcher
  /** Used only when `initialTags` is not given. */
  fetchHashtags?: () => Promise<HashtagCount[]>
  /** Server-rendered page 0; used only if its filters match the first render's. */
  initialDeals?: InitialDeals
  /** Server-rendered chips; when given, chips are not fetched. */
  initialTags?: string[]
  now: Date
}

const GRID = 'grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4 lg:gap-6'

export function DealFeed({
  q,
  tag,
  store = null,
  stores = [],
  onStore,
  sort = 'recientes',
  onSort,
  onTag,
  onClear,
  emptyMessage,
  empty,
  fetchDeals,
  fetchHashtags,
  initialDeals,
  initialTags,
  now,
}: Props) {
  const { deals, status, hasMore, loadingMore, loadMore, retry } = useDeals(
    fetchDeals,
    { q, tag, store, sort },
    initialDeals,
  )
  const [tags, setTags] = useState<string[]>(() => initialTags ?? [])
  // Chips load once; keep the first fetcher so an unstable prop cannot refetch.
  const [loadTags] = useState(() => (initialTags ? undefined : fetchHashtags))

  useEffect(() => {
    if (!loadTags) return
    let cancelled = false
    loadTags()
      .then((list) => {
        if (!cancelled) setTags(list.map((h) => h.tag))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [loadTags])

  return (
    <div className="flex flex-col gap-6">
      {onSort && <SortSelector value={sort} onChange={onSort} />}
      {onStore && stores.length >= 2 && <StoreChips stores={stores} active={store} onSelect={onStore} />}
      {(tags.length > 0 || tag) && <HashtagChips tags={tags} active={tag} onSelect={onTag} />}
      {status === 'loading' && (
        <div data-testid="feed-skeletons" className={GRID}>
          {Array.from({ length: 6 }, (_, i) => (
            <DealCardSkeleton key={i} />
          ))}
        </div>
      )}
      {status === 'error' && <ErrorState onRetry={retry} />}
      {status === 'ready' && deals.length === 0 && (empty ?? <EmptyState message={emptyMessage} onClear={onClear} />)}
      {status === 'ready' && deals.length > 0 && (
        <>
          <div className={GRID}>
            {deals.map((deal) => (
              <DealCard key={deal.publicationId} deal={deal} now={now} />
            ))}
          </div>
          {hasMore && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="mx-auto h-12 rounded-xl border border-line-strong bg-card px-8 text-[15px] font-semibold text-ink hover:bg-surface disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {loadingMore ? 'Cargando…' : 'Cargar más chollos'}
            </button>
          )}
        </>
      )}
    </div>
  )
}
