'use client'

import { Cookie } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { useAllDecided, writeAllConsents } from '../../lib/consent'

const BUTTON =
  'inline-flex min-h-11 flex-1 items-center justify-center rounded-xl px-5 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-primary'

/** Pages where the notice does not block: the deal pages people open from Telegram, and the two policies. */
function exempt(pathname: string): boolean {
  return pathname.startsWith('/oferta/') || pathname === '/cookies' || pathname === '/privacidad'
}

/**
 * Site-wide cookie notice until the reader has answered every purpose (analytics and Awin): a modal that dims
 * the page and makes the rest of it inert, so the reader has to accept or reject to go on. Not on the deal
 * pages (`/oferta/…`), which people open from Telegram, nor on the cookie and privacy policies, where the reader
 * can read first and choose each purpose («Configurar»); the choice made anywhere applies everywhere.
 * Accepting and rejecting are equally easy (same size, both filled, side by side) and apply to every purpose.
 */
export function CookieBanner() {
  const pathname = usePathname() ?? ''
  const decided = useAllDecided()
  const open = decided === false && !exempt(pathname)
  const dialog = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = dialog.current?.parentElement
    if (!open || !root) return
    const others = Array.from(document.body.children).filter((el) => el !== root && !el.contains(root) && !el.hasAttribute('inert'))
    for (const el of others) el.setAttribute('inert', '')
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.focus()
    return () => {
      for (const el of others) el.removeAttribute('inert')
      document.body.style.overflow = overflow
    }
  }, [open])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[rgba(20,22,26,.6)] p-3 backdrop-blur-sm sm:items-center sm:p-6">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Aviso de cookies"
        aria-describedby="aviso-cookies-texto"
        tabIndex={-1}
        className="w-full max-w-[520px] rounded-3xl bg-primary p-6 text-on-primary shadow-[0_24px_48px_rgba(20,22,26,.35)] outline-none sm:p-8"
      >
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
            <Cookie size={24} aria-hidden="true" />
          </span>
          <h2 className="font-display text-xl font-bold tracking-[-0.01em] sm:text-2xl">
            Tu elección sobre las cookies
          </h2>
        </div>
        <p id="aviso-cookies-texto" className="mt-4 leading-relaxed">
          Usamos cookies propias y de terceros para analizar el uso de la web y para los enlaces de afiliado. Para
          continuar, acéptalas o recházalas. También puedes elegir cuáles.
        </p>
        <div className="mt-6 flex gap-3">
          <button type="button" onClick={() => writeAllConsents('no')} className={`${BUTTON} bg-card text-ink hover:bg-surface`}>
            Rechazar
          </button>
          <button type="button" onClick={() => writeAllConsents('yes')} className={`${BUTTON} bg-accent text-on-accent hover:brightness-95`}>
            Aceptar
          </button>
        </div>
        <a
          href="/cookies#preferencias"
          className="mt-4 inline-block text-sm font-semibold underline underline-offset-2 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-primary"
        >
          Configurar
        </a>
      </div>
    </div>
  )
}
