import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Deal } from '../lib/types'
import { ProductPreview } from './ProductPreview'

const deal: Deal = {
  publicationId: 1, status: 'active', endedAt: null,
  publishedAt: '2026-12-09T07:00:00Z',
  price: 13.54,
  previousPrice: 18.04,
  coupon: null,
  hashtags: ['bricolaje'],
  affiliateUrl: 'https://www.amazon.es/dp/B07SXC6YGJ?tag=patobarato-21',
  title: 'Juego de llaves de trinquete',
  imageUrl: 'https://m.media-amazon.com/images/I/413MtI119qL._SL500_.jpg',
  asin: 'B07SXC6YGJ',
  country: 'ES',
  store: 'amazon',
  productId: 7,
  discountPct: 25,
  previousMinPrice: null,
  isLowest: false,
  priceBeforeCoupon: false,
  priceCheckedAt: '2026-12-09T07:47:00Z',
}

const show = (over: Partial<Deal> = {}) => render(<ProductPreview deal={{ ...deal, ...over }} fullPath="/oferta/amazon/x-b07sxc6ygj" />)

describe('ProductPreview', () => {
  it('shows the photo, the price with its discount and when Amazon reported it', () => {
    show()
    expect(screen.getByRole('img', { name: 'Juego de llaves de trinquete' })).toHaveAttribute('src', deal.imageUrl)
    const price = screen.getByTestId('preview-price')
    expect(price).toHaveTextContent('13,54 €')
    expect(price).toHaveTextContent('18,04 €')
    expect(price).toHaveTextContent('-25%')
    expect(price).toHaveTextContent('Precio de Amazon a 9 dic, 08:47. Puede haber cambiado.')
    expect(screen.getByRole('link', { name: /Ir a Amazon/ })).toBeInTheDocument()
  })

  it('shows the price of other stores with the generic note', () => {
    show({ store: 'aliexpress', priceCheckedAt: undefined, discountPct: null, previousPrice: null })
    expect(screen.getByTestId('preview-price')).toHaveTextContent('13,54 €')
    expect(screen.getByTestId('preview-price')).toHaveTextContent('El precio puede cambiar.')
  })

  it('shows no price when the web has none to show or the deal has ended', () => {
    const hidden = show({ price: 0, previousPrice: null, discountPct: null, priceHidden: true, priceCheckedAt: undefined })
    expect(screen.queryByTestId('preview-price')).not.toBeInTheDocument()
    hidden.unmount()
    show({ status: 'ended', endedAt: '2026-12-09T08:00:00Z' })
    expect(screen.queryByTestId('preview-price')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ver precio actual en Amazon/ })).toBeInTheDocument()
  })

  it('says when the promotion ends', () => {
    render(<ProductPreview deal={{ ...deal, dealEndsAt: '2026-12-09T22:59:00Z', primeOnly: true }} fullPath="/x" now={new Date('2026-12-09T09:00:00Z')} />)
    expect(screen.getByTestId('deal-ends')).toHaveTextContent('Termina hoy a las 23:59 · Solo Prime')
  })
})
