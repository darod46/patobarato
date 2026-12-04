import { describe, expect, it, vi } from 'vitest'
import { fetchGuides } from '../../lib/guides-data'
import { GET } from './route'

vi.mock('../../lib/supabase', () => ({ getSupabase: () => ({}) }))
vi.mock('../../lib/guides-data', () => ({
  fetchGuides: vi.fn(async () => [
    { slug: 'que-kindle-comprar', title: 'Qué Kindle comprar', subtitle: 'Sub', category: 'Tecnología' },
  ]),
}))

describe('GET /llms.txt', () => {
  it('serves the summary as UTF-8 plain text with the guides', async () => {
    const res = await GET()
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    const body = await res.text()
    expect(body.startsWith('# PatoBarato\n')).toBe(true)
    expect(body).toContain('https://www.patobarato.com/guias/que-kindle-comprar')
  })

  it('still serves the sections when the guides cannot be read', async () => {
    vi.mocked(fetchGuides).mockRejectedValueOnce(new Error('down'))
    const res = await GET()
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toContain('## Secciones')
    expect(body).not.toContain('## Guías de compra')
  })
})
