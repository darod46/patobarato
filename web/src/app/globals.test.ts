import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'globals.css'), 'utf8')

describe('design tokens', () => {
  it.each([
    ['--color-ink', '#14161a'],
    ['--color-muted', '#5b6470'],
    ['--color-primary', '#1f4fd1'],
    ['--color-accent', '#ffd24d'],
    ['--color-danger', '#b42318'],
    ['--color-success', '#14633a'],
  ])('defines %s = %s', (name, value) => {
    expect(css.toLowerCase()).toContain(`${name}: ${value}`)
  })

  it('uses Inter and Space Grotesk', () => {
    expect(css).toMatch(/--font-sans:\s*"Inter"/)
    expect(css).toMatch(/--font-display:\s*"Space Grotesk"/)
    expect(css).not.toContain('plus-jakarta-sans')
  })
})

describe('dark theme', () => {
  const block = (re: RegExp) => (css.match(re)?.[1] ?? '').replace(/\s+/g, ' ').trim()

  it('the explicit and the automatic dark blocks define the same values', () => {
    const explicit = block(/:root\[data-theme='dark'\] \{([^}]*)\}/)
    const auto = block(/:root:not\(\[data-theme='light'\]\) \{([^}]*)\}/)
    expect(explicit).toContain('--color-card:')
    expect(auto).toBe(explicit)
  })

  it('every color redefined for dark exists in the light theme', () => {
    const dark = [...block(/:root\[data-theme='dark'\] \{([^}]*)\}/).matchAll(/(--color-[\w-]+):/g)].map((m) => m[1])
    const light = block(/@theme \{([^}]*)\}/)
    for (const name of dark) expect(light).toContain(`${name}:`)
  })
})

describe('theme-light scope', () => {
  it('repeats the light value of every color the dark theme changes', () => {
    const body = (re: RegExp) => css.match(re)?.[1] ?? ''
    const values = (b: string) => Object.fromEntries([...b.matchAll(/(--color-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
    const light = values(body(/@theme \{([^}]*)\}/))
    const dark = values(body(/:root\[data-theme='dark'\] \{([^}]*)\}/))
    const scope = values(body(/\.theme-light \{([^}]*)\}/))
    for (const name of Object.keys(dark)) expect(scope[name], name).toBe(light[name])
  })
})

describe('inline theme style', () => {
  it('uses the dark page background of globals.css', async () => {
    const { DARK_BACKGROUND } = await import('../lib/theme')
    expect(css).toMatch(new RegExp(`:root\\[data-theme='dark'\\] \\{[^}]*--color-card: ${DARK_BACKGROUND};`))
  })
})
