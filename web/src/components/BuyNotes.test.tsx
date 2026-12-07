import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BuyNotes } from './BuyNotes'

const notes = {
  forWhom: ['Hogares de tres o cuatro personas', 'Quien quiere freír con muy poco aceite'],
  notFor: ['Familias grandes: 5,5 litros se quedan cortos'],
  check: ['Que te cabe en la encimera'],
}

describe('BuyNotes', () => {
  it('lists who the product suits, who it does not and what to check, and says it is not a test', () => {
    render(<BuyNotes notes={notes} />)
    const section = screen.getByRole('region', { name: '¿Es para ti?' })
    expect(within(section).getByRole('heading', { level: 3, name: 'Te encaja si…' })).toBeInTheDocument()
    expect(within(section).getByText('Hogares de tres o cuatro personas')).toBeInTheDocument()
    expect(within(section).getByText('Familias grandes: 5,5 litros se quedan cortos')).toBeInTheDocument()
    expect(within(section).getByText('Que te cabe en la encimera')).toBeInTheDocument()
    expect(within(section).getByText(/no lo hemos probado/)).toBeInTheDocument()
  })

  it('leaves out an empty group and renders nothing without notes', () => {
    const { container, unmount } = render(<BuyNotes notes={{ ...notes, notFor: [] }} />)
    expect(screen.queryByText('Quizá no es para ti si…')).not.toBeInTheDocument()
    expect(container.querySelectorAll('h3')).toHaveLength(2)
    unmount()
    const empty = render(<BuyNotes notes={{ forWhom: [], notFor: [], check: [] }} />)
    expect(empty.container).toBeEmptyDOMElement()
  })
})
