'use client'

import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { THEME_CHOICES, THEME_EVENT, applyTheme, readTheme, type ThemeChoice } from '../lib/theme'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

const OPTIONS: Record<ThemeChoice, { label: string; Icon: LucideIcon }> = {
  auto: { label: 'Automático', Icon: Monitor },
  light: { label: 'Claro', Icon: Sun },
  dark: { label: 'Oscuro', Icon: Moon },
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(THEME_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(THEME_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** The stored choice; «auto» on the server and in the first client render. */
function useTheme(): ThemeChoice {
  return useSyncExternalStore(subscribe, readTheme, () => 'auto')
}

/**
 * Theme selector. `full`: three labelled options (footer). `compact`: one icon button in the header that
 * moves to the next option (automático, claro, oscuro y vuelta a empezar).
 */
export function ThemeSwitch({ variant = 'full' }: { variant?: 'full' | 'compact' }) {
  const theme = useTheme()

  if (variant === 'compact') {
    const next = THEME_CHOICES[(THEME_CHOICES.indexOf(theme) + 1) % THEME_CHOICES.length]
    const { Icon, label } = OPTIONS[theme]
    return (
      <button
        type="button"
        onClick={() => applyTheme(next)}
        aria-label={`Tema: ${label.toLowerCase()}. Cambiar a ${OPTIONS[next].label.toLowerCase()}`}
        title={`Tema: ${label.toLowerCase()}`}
        className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface ${FOCUS}`}
      >
        <Icon size={20} aria-hidden="true" />
      </button>
    )
  }

  return (
    <div role="radiogroup" aria-label="Tema" className="inline-flex gap-1 rounded-full border border-line bg-surface p-1">
      {THEME_CHOICES.map((choice) => {
        const { label, Icon } = OPTIONS[choice]
        const active = choice === theme
        return (
          <button
            key={choice}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => applyTheme(choice)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm transition-colors ${FOCUS} ${
              active ? 'bg-card font-semibold text-ink shadow-sm' : 'text-muted hover:text-ink'
            }`}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        )
      })}
    </div>
  )
}
