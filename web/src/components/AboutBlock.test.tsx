import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { HeroHighlights } from '../lib/highlights'
import { AboutBlock } from './AboutBlock'

const none: HeroHighlights = { topDiscountPct: null, topDiscountTitle: null, latestCouponTitle: null, hasLowest: false }
const full: HeroHighlights = {
  topDiscountPct: 42,
  topDiscountTitle: 'Smart TV Xiaomi 55"',
  latestCouponTitle: '−6 € en 40 €',
  hasLowest: true,
}

describe('AboutBlock', () => {
  it('says who is behind the site, how it is funded and the guarantees, with no invented figures', () => {
    const { container } = render(<AboutBlock highlights={none} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Hola, soy el Pato' })).toBeInTheDocument()
    expect(screen.getByText(/enlaces de afiliado/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cómo funciona la afiliación' })).toHaveAttribute('href', '/afiliados')
    for (const text of ['Precio comprobado', 'Cupón incluido cuando existe', 'Gratis, sin cuenta']) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    expect(container.textContent).not.toMatch(/\d+(\.\d+)?K\b/)
    expect(screen.queryAllByTestId('hero-badge')).toHaveLength(0)
  })

  it('shows the big mascot, lazily, with one badge per real highlight', () => {
    render(<AboutBlock highlights={full} />)
    const img = screen.getByRole('img', { name: 'Mascota de PatoBarato, un pato superhéroe' })
    expect(img).toHaveAttribute('src', '/pato-heroe.svg')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(screen.getAllByTestId('hero-badge').map((b) => b.textContent)).toEqual([
      '-42%Smart TV Xiaomi 55"',
      'Cupón−6 € en 40 €',
      'Mínimo histórico',
    ])
  })

  it('links to Telegram with the subscriber count when known', () => {
    const { unmount } = render(<AboutBlock highlights={none} members="1.240" />)
    expect(screen.getByRole('link', { name: 'Recibirlos en Telegram' })).toHaveAttribute('href', 'https://t.me/patobarato')
    expect(screen.getByText('1.240 suscriptores · gratis')).toBeInTheDocument()
    unmount()
    render(<AboutBlock highlights={none} />)
    expect(screen.queryByText(/suscriptores/)).toBeNull()
  })
})
