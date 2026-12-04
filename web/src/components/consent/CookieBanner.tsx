'use client'

import { Cookie } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useAllDecided, writeAllConsents } from '../../lib/consent'

const BUTTON =
  'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-5 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-primary sm:flex-none sm:min-w-32'

/** Pages without the notice: the deal pages people open from Telegram, and the two policies. */
function exempt(pathname: string): boolean {
  return pathname.startsWith('/oferta/') || pathname === '/cookies' || pathname === '/privacidad'
}

/**
 * Site-wide cookie notice until the reader has answered every purpose (analytics and Awin): a card in the
 * primary colour fixed at the bottom of the screen, which does not block the page. Not on the deal pages
 * (`/oferta/…`), which people open from Telegram, nor on the cookie and privacy policies, where the reader can
 * read first and choose each purpose («Configurar»); the choice made anywhere applies everywhere.
 * Accepting and rejecting are equally easy (same size, both filled, side by side) and apply to every purpose.
 */
export function CookieBanner() {
  const pathname = usePathname() ?? ''
  const decided = useAllDecided()
  if (decided !== false || exempt(pathname)) return null
  return (
    <div
      role="region"
      aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-[880px] rounded-2xl bg-primary p-4 text-on-primary shadow-[0_16px_40px_rgba(20,22,26,.3)] sm:inset-x-6 sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
            <Cookie size={22} aria-hidden="true" />
          </span>
          <p className="text-sm leading-relaxed sm:text-[15px]">
            Usamos cookies propias y de terceros para analizar el uso de la web y para los enlaces de afiliado.
            Puedes aceptarlas, rechazarlas o elegir cuáles.{' '}
            <a
              href="/cookies#preferencias"
              className="font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-primary"
            >
              Configurar
            </a>
          </p>
        </div>
        <div className="flex shrink-0 gap-3">
          <button type="button" onClick={() => writeAllConsents('no')} className={`${BUTTON} bg-card text-ink hover:bg-surface`}>
            Rechazar
          </button>
          <button type="button" onClick={() => writeAllConsents('yes')} className={`${BUTTON} bg-accent text-on-accent hover:brightness-95`}>
            Aceptar
          </button>
        </div>
      </div>
    </div>
  )
}
