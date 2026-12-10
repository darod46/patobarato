import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const listAlertRequests = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase/browser', () => ({ createBrowserSupabase: () => ({}) }))
vi.mock('../../lib/alert-requests', async (orig) => ({
  ...(await orig<typeof import('../../lib/alert-requests')>()),
  listAlertRequests,
}))

import SeguimientoPage from './page'

const row = {
  id: 2, createdAt: '2026-12-10T10:00:00Z', price: 49.99, currentPrice: 39.99, currentPriceAt: '2026-12-10T11:00:00Z', followed: true, user: 'ab12cd', store: 'amazon',
  title: 'Cosori freidora 5,5 L', pageUrl: 'https://www.patobarato.com/oferta/amazon/freidora-b0abcdef12',
  storeUrl: 'https://www.amazon.es/dp/B0ABCDEF12',
}

describe('SeguimientoPage', () => {
  beforeEach(() => { listAlertRequests.mockReset() })

  it('lists the links with their price, whether they are followed, and the totals', async () => {
    listAlertRequests.mockResolvedValue([
      row,
      { ...row, id: 1, price: null, currentPrice: null, currentPriceAt: null, followed: false, store: 'aliexpress', title: 'Monitor', pageUrl: null, storeUrl: null },
    ])
    render(<SeguimientoPage />)
    expect(screen.getByRole('status')).toHaveTextContent('Cargando')
    const table = await screen.findByRole('table')
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toHaveTextContent('Cosori freidora 5,5 L')
    expect(rows[1]).toHaveTextContent('49,99 €')
    // The last price read and how much it moved since the link was sent.
    expect(rows[1]).toHaveTextContent('39,99 €')
    expect(rows[1]).toHaveTextContent('−20 %')
    expect(within(table).getByRole('columnheader', { name: 'Precio inicial' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Precio actual' })).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('Amazon')
    expect(within(rows[1]).getByText('Sí')).toBeInTheDocument()
    expect(within(rows[1]).getByRole('link', { name: 'Ficha en la web' })).toHaveAttribute('href', row.pageUrl)
    expect(within(rows[1]).getByRole('link', { name: 'Abrir en la tienda' })).toHaveAttribute('href', row.storeUrl)
    expect(rows[2]).toHaveTextContent('Sin precio')
    expect(within(rows[2]).getByText('No')).toBeInTheDocument()
    expect(within(rows[2]).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByTestId('summary')).toHaveTextContent('2 enlaces de 1 personas · 2 productos distintos · 1 en seguimiento')
  })

  it('shows an empty message and errors', async () => {
    listAlertRequests.mockResolvedValue([])
    const { unmount } = render(<SeguimientoPage />)
    expect(await screen.findByText('Nadie ha enviado enlaces todavía')).toBeInTheDocument()
    unmount()
    listAlertRequests.mockRejectedValue(new Error('permiso denegado'))
    render(<SeguimientoPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('permiso denegado')
  })
})
