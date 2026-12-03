'use client'

import { useSyncExternalStore } from 'react'

/**
 * The reader's choices about non-technical cookies, one per purpose, kept in this browser. Storing a choice is
 * technical and needs no consent.
 * - `awin`: Awin's affiliate cookies, in the tyre finder of the tyre guides.
 * - `analytics`: Google Analytics through Firebase (visit statistics).
 */
export type Purpose = 'awin' | 'analytics'
export const PURPOSES: readonly Purpose[] = ['analytics', 'awin']

export const CONSENT_KEYS: Record<Purpose, string> = {
  awin: 'pb-consent-awin',
  analytics: 'pb-consent-analytics',
}
/** Kept for the Awin finder and its tests: the key of the first purpose the site asked about. */
export const CONSENT_KEY = CONSENT_KEYS.awin
const EVENT = 'pb-consent-change'

export type Consent = 'yes' | 'no' | null

// Fallback when storage is blocked (private mode): the choice only lasts while the page is open.
const memory: Record<Purpose, Consent> = { awin: null, analytics: null }

export function readConsent(purpose: Purpose = 'awin'): Consent {
  try {
    const value = window.localStorage.getItem(CONSENT_KEYS[purpose])
    return value === 'yes' || value === 'no' ? value : null
  } catch {
    return memory[purpose]
  }
}

function store(purpose: Purpose, value: Consent): void {
  try {
    if (value === null) window.localStorage.removeItem(CONSENT_KEYS[purpose])
    else window.localStorage.setItem(CONSENT_KEYS[purpose], value)
  } catch {
    memory[purpose] = value
  }
}

/** Saves one purpose's choice (null forgets it, so the banner asks again) and tells every component on the page. */
export function writeConsent(value: Consent, purpose: Purpose = 'awin'): void {
  store(purpose, value)
  window.dispatchEvent(new Event(EVENT))
}

/** The banner's «Aceptar» / «Rechazar»: the same answer for every purpose. */
export function writeAllConsents(value: Consent): void {
  for (const p of PURPOSES) store(p, value)
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** One purpose's stored choice; `undefined` during the server render and hydration (nothing is decided there). */
export function useConsent(purpose: Purpose = 'awin'): Consent | undefined {
  return useSyncExternalStore<Consent | undefined>(
    subscribe,
    () => readConsent(purpose),
    () => undefined,
  )
}

/** True once every purpose has an answer (the banner then stays closed); `undefined` while hydrating. */
export function useAllDecided(): boolean | undefined {
  return useSyncExternalStore<boolean | undefined>(
    subscribe,
    () => PURPOSES.every((p) => readConsent(p) !== null),
    () => undefined,
  )
}
