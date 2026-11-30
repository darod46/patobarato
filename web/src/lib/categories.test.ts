import { describe, expect, it } from 'vitest'
import { categoryCover, categoryLabel, listedCategories } from './categories'
import type { PageCopy } from './types'

const copy = (slug: string) => ({ kind: 'category', slug }) as PageCopy

describe('categories', () => {
  it('lists hashtags with deals and an editorial copy, never stores or promo tags', () => {
    const tags = [
      { tag: 'tecnologia', count: 40 },
      { tag: 'gaming', count: 3 },
      { tag: 'blackfriday', count: 12 },
      { tag: 'amazon', count: 300 },
      { tag: 'hogar', count: 0 },
    ]
    const copies = [copy('tecnologia'), copy('gaming'), copy('amazon'), copy('hogar')]
    expect(listedCategories(tags, copies).map((t) => t.tag)).toEqual(['tecnologia', 'gaming'])
  })

  it('names and illustrates categories', () => {
    expect(categoryLabel('tecnologia')).toBe('Tecnología')
    expect(categoryLabel('gaming')).toBe('Gaming')
    expect(categoryCover('hogar')).toBe('/categorias/hogar.jpeg')
    expect(categoryCover('gaming')).toBe('/categorias/gaming.jpeg')
    expect(categoryCover('general')).toBeNull()
  })
})
