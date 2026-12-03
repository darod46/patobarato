'use client'

import { ShoppingCart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { amazonSubtag, currentPlatform, linkTarget, openAmazon, withAmazonSubtag, type Platform } from '../lib/amazonLink'
import { storeInfo } from '../lib/stores'

type Variant = 'primary' | 'secondary'

type Props = {
  url: string
  store: string
  className?: string
  /** `secondary`: white, bordered link (e.g. an ended deal's "current price" link). */
  variant?: Variant
  /** Overrides the store's CTA text. */
  label?: string
  /** A coupon code copied to the clipboard on tap, before the store opens (paste it at checkout). */
  copyCode?: string | null
  /** Product slug for Amazon's tracking subtag (`ascsubtag=pb-{slug}`); other stores ignore it. */
  subtag?: string | null
  /** Shown but not usable (a new model not in the store yet): a disabled button, no link. */
  disabled?: boolean
}

/** Starts the copy inside the click, while the page still has the user gesture; never blocks the link. */
function copyOnClick(code: string | null | undefined) {
  if (!code) return
  try {
    void navigator.clipboard?.writeText(code).catch(() => {})
  } catch {
    // No clipboard: the code stays visible above the button.
  }
}

const BASE =
  'flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

const STYLES: Record<Variant, string> = {
  primary: `${BASE} bg-accent font-extrabold text-on-accent shadow-sm hover:bg-accent/90`,
  secondary: `${BASE} border border-line bg-card font-semibold text-ink hover:bg-surface`,
}

/** Buy button: Amazon keeps the per-platform behaviour; every other store is a plain new-tab link. */
export function BuyButton({ url, store, className = '', variant = 'primary', label, copyCode, subtag, disabled = false }: Props) {
  const style = `${STYLES[variant]} ${className}`
  const text = label ?? storeInfo(store).cta
  if (disabled) {
    return (
      <button type="button" disabled className={`${style} cursor-not-allowed opacity-50`}>
        <ShoppingCart size={18} aria-hidden="true" />
        {text}
      </button>
    )
  }
  if (store !== 'amazon') {
    return (
      <a href={url} target="_blank" rel="sponsored noopener noreferrer" onClick={() => copyOnClick(copyCode)} className={style}>
        <ShoppingCart size={18} aria-hidden="true" />
        {text}
      </a>
    )
  }
  return <AmazonLink url={withAmazonSubtag(url, amazonSubtag(subtag))} className={style} label={text} copyCode={copyCode} />
}

/** Keeps the v1 per-platform behaviour (Android intent, iOS same tab, desktop new tab). */
function AmazonLink({ url, className, label, copyCode }: { url: string; className: string; label: string; copyCode?: string | null }) {
  // The server cannot know the device: it renders desktop attributes and the real
  // platform is applied after mount, so hydration always matches.
  const [platform, setPlatform] = useState<Platform>('desktop')
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => setPlatform(currentPlatform()), [])

  return (
    <a
      href={url}
      target={linkTarget(platform)}
      rel="sponsored noopener noreferrer"
      onClick={(event) => {
        copyOnClick(copyCode)
        openAmazon(event, url, platform)
      }}
      className={className}
    >
      <ShoppingCart size={18} aria-hidden="true" />
      {label}
    </a>
  )
}
