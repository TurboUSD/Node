import type { Metadata, Viewport } from 'next'
import SiteFooter from '@/components/SiteFooter'
import SiteHeader from '@/components/SiteHeader'
import { TC_BOOT, TC_BOOT_CSS } from '@/components/tusd-chrome/boot'
import { tcFonts } from '@/components/tusd-chrome/fonts'
import '@/components/tusd-chrome/kit.css'
import '@/components/tusd-chrome/chrome.css'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://network.turbousd.com'),
  title: 'TurboUSD Network',
  description: 'TurboUSD node network: mining dashboard, live stats, and node setup.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#000000',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // the language script below may set lang and a class on <html> before React hydrates it
    <html lang="en" suppressHydrationWarning className={tcFonts}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: TC_BOOT_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: TC_BOOT }} />

        {/* PWA manifest */}
        <link rel="manifest" href="/manifest.json" />

        {/* iOS PWA: full-screen standalone experience */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="₸USD" />

        {/* Android PWA */}
        <meta name="mobile-web-app-capable" content="yes" />

        {/* Icons */}
        <link rel="icon" href="https://turbousd.com/wp-content/uploads/2026/04/cropped-TurboUSD_tc-32x32.png" sizes="32x32" />
        <link rel="icon" href="https://turbousd.com/wp-content/uploads/2026/04/cropped-TurboUSD_tc-192x192.png" sizes="192x192" />
        <link rel="apple-touch-icon" href="https://turbousd.com/wp-content/uploads/2026/04/cropped-TurboUSD_tc-180x180.png" />
      </head>
      <body>
        {/* on every page: turbousd.com's header, with this site's own sections under it, and its footer */}
        <SiteHeader />
        <div className="tn-page">
          <div className="tn-grid" aria-hidden />
          {children}
        </div>
        <SiteFooter />
      </body>
    </html>
  )
}
