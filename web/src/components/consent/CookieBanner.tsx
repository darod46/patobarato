'use client'

import { Cookie } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useAllDecided, writeAllConsents } from '../../lib/consent'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const BUTTON = `inline-flex min-h-10 flex-1 items-center justify-center rounded-xl px-4 text-sm font-semibold sm:flex-none ${FOCUS}`

/**
 * Site-wide cookie notice until the reader has answered every purpose (analytics and Awin). Not on the deal
 * pages (`/oferta/…`), which people open from Telegram; the choice made anywhere applies everywhere.
 * Accepting and rejecting are equally easy (same size, same place) and apply to every purpose; each one can be
 * set on its own in the cookie policy («Configurar»).
 */
export function CookieBanner() {
  const pathname = usePathname() ?? ''
  const decided = useAllDecided()
  if (decided !== false || pathname.startsWith('/oferta/')) return null
  return (
    <div
      role="region"
      aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-[720px] rounded-2xl border border-line bg-card p-4 shadow-[0_12px_32px_rgba(20,22,26,.16)] sm:inset-x-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <p className="flex gap-2 text-sm leading-relaxed text-muted">
          <Cookie size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-ink" />
          <span>
            Con tu permiso, usamos cookies de Google Analytics para contar las visitas de forma agregada y, en el
            buscador de neumáticos de las guías, cookies de Awin para atribuir las compras como afiliados.{' '}
            <a href="/cookies#preferencias" className="font-semibold text-primary underline underline-offset-2 hover:text-primary-hover">
              Configurar
            </a>
          </span>
        </p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => writeAllConsents('no')} className={`${BUTTON} border border-line bg-card text-ink hover:bg-surface`}>
            Rechazar
          </button>
          <button type="button" onClick={() => writeAllConsents('yes')} className={`${BUTTON} bg-primary text-on-primary hover:bg-primary-hover`}>
            Aceptar
          </button>
        </div>
      </div>
    </div>
  )
}
