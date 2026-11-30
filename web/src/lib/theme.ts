/**
 * Light / dark / automatic theme. The choice is kept in localStorage (no cookie, so cached pages stay
 * static); «auto» is the default and stores nothing. `data-theme` on <html> is set only for an explicit
 * choice, and globals.css follows the system setting when it is missing.
 */
export type ThemeChoice = 'auto' | 'light' | 'dark'

export const THEME_KEY = 'pb-theme'
export const THEME_CHOICES: ThemeChoice[] = ['auto', 'light', 'dark']

export function parseTheme(value: string | null | undefined): ThemeChoice {
  return value === 'light' || value === 'dark' ? value : 'auto'
}

export function readTheme(): ThemeChoice {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY))
  } catch {
    return 'auto'
  }
}

/** Applies the choice to <html> and remembers it (forgets it for «auto»). */
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement
  if (choice === 'auto') delete root.dataset.theme
  else root.dataset.theme = choice
  try {
    if (choice === 'auto') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, choice)
  } catch {
    // Storage blocked (private mode): the choice lasts until the page is left.
  }
  window.dispatchEvent(new Event(THEME_EVENT))
}

export const THEME_EVENT = 'pb-theme-change'

/** Runs in <head> before the first paint, so a stored choice shows without a flash of the other theme. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

/** Dark page background (--color-card in the dark theme of globals.css). */
export const DARK_BACKGROUND = '#15171c'

/**
 * Inline in <head>: paints the dark background as soon as the HTML arrives, before the stylesheet
 * loads, so a reload in dark mode never flashes white. Same selectors as the dark blocks of globals.css.
 */
export const THEME_INIT_STYLE =
  `html[data-theme='dark']{color-scheme:dark;background:${DARK_BACKGROUND}}` +
  `@media (prefers-color-scheme:dark){html:not([data-theme='light']){color-scheme:dark;background:${DARK_BACKGROUND}}}`
