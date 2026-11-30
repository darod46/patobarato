import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { THEME_INIT_SCRIPT, THEME_KEY, applyTheme, parseTheme } from '../lib/theme'
import { ThemeSwitch } from './ThemeSwitch'

afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('theme', () => {
  it('defaults to auto: nothing stored and no data-theme', () => {
    expect(parseTheme(null)).toBe('auto')
    expect(parseTheme('rojo')).toBe('auto')
    render(<ThemeSwitch />)
    expect(screen.getByRole('radio', { name: 'Automático' })).toHaveAttribute('aria-checked', 'true')
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('stores light/dark, sets data-theme and forgets it for auto', () => {
    render(<ThemeSwitch />)
    fireEvent.click(screen.getByRole('radio', { name: 'Oscuro' }))
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('radio', { name: 'Oscuro' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Automático' }))
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('compact button cycles auto → light → dark → auto and stays in sync with the full switch', () => {
    render(
      <>
        <ThemeSwitch variant="compact" />
        <ThemeSwitch />
      </>,
    )
    const button = () => screen.getByRole('button', { name: /^Tema:/ })
    expect(button()).toHaveAccessibleName('Tema: automático. Cambiar a claro')
    fireEvent.click(button())
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(screen.getByRole('radio', { name: 'Claro' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(button())
    expect(document.documentElement.dataset.theme).toBe('dark')
    fireEvent.click(button())
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('init script applies a stored choice before hydration', () => {
    localStorage.setItem(THEME_KEY, 'dark')
    new Function(THEME_INIT_SCRIPT)()
    expect(document.documentElement.dataset.theme).toBe('dark')
    act(() => applyTheme('auto'))
    localStorage.setItem(THEME_KEY, 'azul')
    new Function(THEME_INIT_SCRIPT)()
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})
