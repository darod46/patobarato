import { Search } from 'lucide-react'

/**
 * Header search on `md+`: typing and pressing Enter submits a plain GET form to `/buscar?q=…`
 * (works without JavaScript). Below `md` the same field lives at the top of the menu panel (MobileNav).
 */
export function SearchTrigger() {
  return (
    <form action="/buscar" method="get" role="search" aria-label="Buscar chollos" className="hidden w-full max-w-[300px] min-w-[170px] md:block">
      <label className="group relative flex items-center">
        <span className="sr-only">Buscar chollos</span>
        <Search
          size={18}
          aria-hidden="true"
          className="pointer-events-none absolute left-4 text-muted transition-colors group-focus-within:text-primary"
        />
        <input
          type="search"
          name="q"
          placeholder="Buscar chollos…"
          autoComplete="off"
          enterKeyHint="search"
          className="h-11 w-full rounded-full border border-line bg-surface pr-4 pl-11 text-[15px] text-ink placeholder:text-muted transition-colors hover:border-line-strong focus:border-primary focus:bg-card focus:outline-none focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
    </form>
  )
}
