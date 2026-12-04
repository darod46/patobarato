import { Analytics as VercelAnalytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Analytics } from '../components/consent/Analytics'
import { CookieBanner } from '../components/consent/CookieBanner'
import { THEME_INIT_SCRIPT, THEME_INIT_STYLE } from '../lib/theme'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://www.patobarato.com'),
  title: 'Chollos y ofertas de Amazon · PatoBarato',
  description: 'Chollos y ofertas de Amazon, seleccionados cada día por PatoBarato.',
  alternates: { canonical: '/', languages: { 'es-ES': '/', 'x-default': '/' } },
  other: { 'geo.region': 'ES' },
  icons: { icon: '/favicon.ico' },
  openGraph: {
    type: 'website',
    siteName: 'PatoBarato',
    locale: 'es_ES',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'PatoBarato · El pato que caza los chollos de Amazon antes de que vuelen' }],
  },
  twitter: { card: 'summary_large_image', images: ['/og.png'] },
}

/** Lets the browser draw its own default canvas dark when the system is dark, before any CSS. */
export const viewport: Viewport = { colorScheme: 'light dark' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the theme script may set data-theme on <html> before React hydrates.
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: THEME_INIT_STYLE }} />
      </head>
      <body>
        {children}
        <CookieBanner />
        <Analytics />
        {/* Core Web Vitals of real visits (Vercel Speed Insights): no cookies and no personal data, so it needs
            no consent. Search Console only shows them once Chrome has enough traffic (CrUX). */}
        <SpeedInsights />
        {/* Visit counts (Vercel Web Analytics): no cookies and nothing that identifies the reader, so it loads for
            everyone, including readers who have not answered the cookie notice. */}
        <VercelAnalytics />
      </body>
    </html>
  )
}
