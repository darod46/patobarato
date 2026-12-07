import { Check, ClipboardCheck, X } from 'lucide-react'
import type { BuyNotes as Notes } from '../lib/types'

const GROUPS = [
  { key: 'forWhom', title: 'Te encaja si…', Icon: Check, tone: 'text-success' },
  { key: 'notFor', title: 'Quizá no es para ti si…', Icon: X, tone: 'text-danger' },
  { key: 'check', title: 'Antes de comprar, comprueba', Icon: ClipboardCheck, tone: 'text-primary' },
] as const

/**
 * «¿Es para ti?»: who the product suits, who it does not and what to check in the store before buying.
 * Written by DeepSeek from the product's name and description (bot runner `product_facets`), so the block
 * says so: it is orientation, not a test of the product.
 */
export function BuyNotes({ notes }: { notes: Notes }) {
  const groups = GROUPS.filter((g) => notes[g.key].length > 0)
  if (groups.length === 0) return null
  return (
    <section aria-labelledby="es-para-ti" className="mt-8 rounded-2xl border border-line bg-card p-5 md:p-6">
      <h2 id="es-para-ti" className="font-display text-lg font-bold tracking-[-0.02em] md:text-xl">
        ¿Es para ti?
      </h2>
      <div className="mt-4 grid gap-5 md:grid-cols-3 md:gap-6">
        {groups.map(({ key, title, Icon, tone }) => (
          <div key={key}>
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
            <ul className="mt-2 flex flex-col gap-2 text-sm leading-relaxed">
              {notes[key].map((text) => (
                <li key={text} className="flex gap-2">
                  <Icon size={16} aria-hidden="true" className={`mt-0.5 shrink-0 ${tone}`} />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">
        Orientación elaborada a partir del nombre y la descripción del producto; no lo hemos probado. Confirma los
        detalles en la tienda.
      </p>
    </section>
  )
}
