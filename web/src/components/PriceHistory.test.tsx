import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PriceHistory } from './PriceHistory'

const p = (publishedAt: string, price: number | null) => ({ publishedAt, price })

describe('PriceHistory', () => {
  it('summarises the prices and lists the publications, newest first', () => {
    render(
      <PriceHistory
        points={[p('2026-09-01T10:00:00Z', 60), p('2026-10-01T10:00:00Z', 45), p('2026-11-20T10:00:00Z', 52.5)]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Historial de precio en PatoBarato' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'Lo hemos publicado 3 veces desde el 1 de septiembre de 2026. El precio más bajo fue 45,00 € (1 oct) y el más alto, 60,00 € (1 sept).',
      ),
    ).toBeInTheDocument()
    const rows = screen.getAllByRole('row').slice(1).map((r) => r.textContent!.replace(/\u00a0/g, ' '))
    expect(rows).toEqual(['20 nov 202652,50 €', '1 oct 202645,00 €', '1 sept 202660,00 €'])
    expect(screen.getByText(/Son los precios a los que lo hemos publicado; la tienda puede haber tenido otros/)).toBeInTheDocument()
  })

  it('points out when the current price is the lowest we have published', () => {
    render(<PriceHistory points={[p('2026-09-01T10:00:00Z', 60), p('2026-11-20T10:00:00Z', 45)]} />)
    expect(screen.getByText(/Es el precio más bajo que hemos publicado\./)).toBeInTheDocument()
  })

  it('a first publication says so, without a table', () => {
    render(<PriceHistory points={[p('2026-11-20T10:00:00Z', 45)]} />)
    expect(screen.getByText('Es la primera vez que publicamos este producto, el 20 de noviembre de 2026.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('without prices (Amazon) lists only the dates', () => {
    render(<PriceHistory points={[p('2026-09-01T10:00:00Z', null), p('2026-11-20T10:00:00Z', null)]} />)
    expect(screen.getByText('Lo hemos publicado 2 veces desde el 1 de septiembre de 2026.')).toBeInTheDocument()
    expect(screen.queryByText(/€/)).toBeNull()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['20 nov 2026', '1 sept 2026'])
  })

  it('renders nothing without publications', () => {
    const { container } = render(<PriceHistory points={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
