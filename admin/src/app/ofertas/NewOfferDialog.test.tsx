import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  enqueueJob: vi.fn(),
  jobState: { status: null as string | null, error: null as string | null, result: null as unknown, stuck: false },
  listFeeds: vi.fn(),
  searchCatalog: vi.fn(),
}))

vi.mock('../../lib/supabase/browser', () => ({ createBrowserSupabase: () => ({}) }))
vi.mock('../../lib/jobs', () => ({ enqueueJob: m.enqueueJob, useJob: () => m.jobState }))

vi.mock('../../lib/catalog', () => ({ listFeeds: m.listFeeds, searchCatalog: m.searchCatalog }))

import { NewOfferDialog } from './NewOfferDialog'

beforeEach(() => {
  vi.resetAllMocks()
  m.enqueueJob.mockResolvedValue(11)
  m.jobState = { status: null, error: null, result: null, stuck: false }
  m.listFeeds.mockResolvedValue([
    { store: 'mibro', products: 50, lastRunAt: '2026-12-10T13:00:00Z', lastError: null },
    { store: 'neumaticos', products: 36457, lastRunAt: '2026-12-10T13:00:00Z', lastError: 'AwinFeedError: truncated' },
  ])
  m.searchCatalog.mockResolvedValue([
    { id: 7, title: 'Mibro Watch GS Pro', brand: 'Mibro', price: 59.99, previousPrice: 89.99, discountPct: 33, imageUrl: null, url: 'https://es.mibrofit.com/products/gs-pro' },
    { id: 8, title: 'Mibro Watch C4', brand: 'Mibro', price: 39.99, previousPrice: null, discountPct: null, imageUrl: null, url: 'https://es.mibrofit.com/products/c4' },
  ])
})

async function openFeed() {
  render(<NewOfferDialog onCreated={() => {}} onClose={() => {}} />)
  await userEvent.click(screen.getByRole('tab', { name: 'Desde el feed' }))
  await screen.findByRole('radio', { name: /Mibro Watch GS Pro/ })
}

async function submit(url = 'https://www.amazon.es/dp/B0TEST') {
  await userEvent.type(screen.getByLabelText('Enlace del producto'), url)
  await userEvent.click(screen.getByRole('button', { name: 'Crear borrador' }))
}

describe('NewOfferDialog', () => {
  it('enqueues create_offer_from_url with the pasted link', async () => {
    render(<NewOfferDialog onCreated={() => {}} onClose={() => {}} />)
    await submit()
    await waitFor(() =>
      expect(m.enqueueJob).toHaveBeenCalledWith(expect.anything(), 'create_offer_from_url', {
        url: 'https://www.amazon.es/dp/B0TEST',
      }),
    )
  })

  it('new offer dialog opens the draft on job done', async () => {
    const onCreated = vi.fn()
    render(<NewOfferDialog onCreated={onCreated} onClose={() => {}} />)
    m.jobState = { status: 'done', error: null, result: { publication_id: 42 }, stuck: false }
    await submit()
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('42'))
  })

  it('new offer dialog shows job error text', async () => {
    render(<NewOfferDialog onCreated={() => {}} onClose={() => {}} />)
    m.jobState = { status: 'error', error: 'No se pudo leer el producto', result: null, stuck: false }
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo leer el producto')
  })

  it('passes on the DeepSeek error of a draft that was created anyway', async () => {
    const onCreated = vi.fn()
    render(<NewOfferDialog onCreated={onCreated} onClose={() => {}} />)
    m.jobState = { status: 'done', error: null, result: { publication_id: 42, text_error: 'DeepSeek no ha podido' }, stuck: false }
    await submit()
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('42', 'DeepSeek no ha podido'))
  })

  describe('from the feed', () => {
    it('lists the products of the first store with a feed, with price and discount', async () => {
      await openFeed()
      expect(m.searchCatalog).toHaveBeenCalledWith(expect.anything(), { store: 'mibro', query: '', onlySale: false })
      const first = screen.getByRole('radio', { name: /Mibro Watch GS Pro/ })
      expect(first.closest('label')).toHaveTextContent('59,99 €')
      expect(first.closest('label')).toHaveTextContent('89,99 €')
      expect(first.closest('label')).toHaveTextContent('-33 %')
      expect(screen.getByRole('button', { name: 'Crear borrador' })).toBeDisabled()
    })

    it('creates the draft from the chosen product link', async () => {
      await openFeed()
      await userEvent.click(screen.getByRole('radio', { name: /Mibro Watch C4/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Crear borrador' }))
      await waitFor(() =>
        expect(m.enqueueJob).toHaveBeenCalledWith(expect.anything(), 'create_offer_from_url', {
          url: 'https://es.mibrofit.com/products/c4',
        }),
      )
    })

    it('searches again when the store, the words or the sale filter change', async () => {
      await openFeed()
      await userEvent.selectOptions(screen.getByLabelText('Tienda'), 'neumaticos')
      await waitFor(() => expect(m.searchCatalog).toHaveBeenLastCalledWith(expect.anything(), { store: 'neumaticos', query: '', onlySale: false }))
      expect(screen.getByText(/La última descarga del feed falló/)).toBeInTheDocument()
      await userEvent.type(screen.getByLabelText('Buscar en el feed'), 'michelin')
      await userEvent.click(screen.getByLabelText('Solo rebajados'))
      await waitFor(() => expect(m.searchCatalog).toHaveBeenLastCalledWith(expect.anything(), { store: 'neumaticos', query: 'michelin', onlySale: true }))
    })

    it('says so when no store has a feed yet, and when nothing matches', async () => {
      m.listFeeds.mockResolvedValue([])
      render(<NewOfferDialog onCreated={() => {}} onClose={() => {}} />)
      await userEvent.click(screen.getByRole('tab', { name: 'Desde el feed' }))
      expect(await screen.findByText(/Ninguna tienda tiene todavía productos de feed/)).toBeInTheDocument()
    })

    it('shows an empty result', async () => {
      m.searchCatalog.mockResolvedValue([])
      render(<NewOfferDialog onCreated={() => {}} onClose={() => {}} />)
      await userEvent.click(screen.getByRole('tab', { name: 'Desde el feed' }))
      expect(await screen.findByText('Ningún producto coincide.')).toBeInTheDocument()
    })

    it('shows a read error', async () => {
      m.listFeeds.mockRejectedValue(new Error('sin permiso'))
      render(<NewOfferDialog onCreated={() => {}} onClose={() => {}} />)
      await userEvent.click(screen.getByRole('tab', { name: 'Desde el feed' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('sin permiso')
    })
  })
})
