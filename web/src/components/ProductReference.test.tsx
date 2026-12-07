import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProductReference } from './ProductReference'

const terms = () => screen.getAllByRole('term').map((t) => t.textContent)
const values = () => screen.getAllByRole('definition').map((t) => t.textContent)

describe('ProductReference', () => {
  it('shows the full name in the store and the ASIN of an Amazon product', () => {
    render(<ProductReference deal={{ store: 'amazon', asin: 'B0GTWFK23C', storeTitle: 'Bosch IXO8 atornillador a batería, 06039E0000' }} />)
    expect(screen.getByRole('heading', { name: 'Referencia del producto' })).toBeInTheDocument()
    expect(terms()).toEqual(['Nombre completo en Amazon', 'Referencia de Amazon (ASIN)'])
    expect(values()).toEqual(['Bosch IXO8 atornillador a batería, 06039E0000', 'B0GTWFK23C'])
  })

  it('shows only the reference when the page already shows the store title', () => {
    render(<ProductReference deal={{ store: 'aliexpress', asin: '1005012442093396' }} />)
    expect(terms()).toEqual(['Referencia de AliExpress'])
    expect(values()).toEqual(['1005012442093396'])
  })

  it('shows the brand and the model when they are known', () => {
    render(<ProductReference deal={{ store: 'aliexpress', asin: '1005012442093396', brand: 'Cosori', model: 'CP158-AF' }} />)
    expect(terms()).toEqual(['Marca', 'Modelo', 'Referencia de AliExpress'])
    expect(values()).toEqual(['Cosori', 'CP158-AF', '1005012442093396'])
  })
})
