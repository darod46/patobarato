'use client'

import { useConsent, writeConsent, type Purpose } from '../../lib/consent'

const PURPOSE_LABEL: Record<Purpose, string> = {
  analytics: 'Analítica (Google Analytics)',
  awin: 'Afiliación del buscador de neumáticos (Awin)',
}
const STATE: Record<'yes' | 'no' | 'null', string> = { yes: 'Aceptadas', no: 'Rechazadas', null: 'Sin decidir' }
const BTN = 'inline-flex min-h-10 items-center rounded-xl border px-3 text-sm font-semibold'

function Row({ purpose }: { purpose: Purpose }) {
  const consent = useConsent(purpose)
  if (consent === undefined) return null
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="min-w-56 flex-1">
        <strong>{PURPOSE_LABEL[purpose]}</strong>: {STATE[consent ?? 'null']}
      </span>
      <span className="flex gap-2">
        <button
          type="button"
          aria-pressed={consent === 'no'}
          aria-label={`Rechazar ${PURPOSE_LABEL[purpose]}`}
          onClick={() => writeConsent('no', purpose)}
          className={`${BTN} ${consent === 'no' ? 'border-ink bg-ink text-card' : 'border-line'}`}
        >
          Rechazar
        </button>
        <button
          type="button"
          aria-pressed={consent === 'yes'}
          aria-label={`Aceptar ${PURPOSE_LABEL[purpose]}`}
          onClick={() => writeConsent('yes', purpose)}
          className={`${BTN} ${consent === 'yes' ? 'border-primary bg-primary text-on-primary' : 'border-line'}`}
        >
          Aceptar
        </button>
      </span>
    </li>
  )
}

/** On the cookie policy: each purpose's current choice, changeable on its own. */
export function CookiePreferences() {
  return (
    <ul id="preferencias" aria-label="Tus preferencias de cookies" className="not-prose my-4 flex scroll-mt-32 flex-col gap-3 pl-0">
      <Row purpose="analytics" />
      <Row purpose="awin" />
    </ul>
  )
}
