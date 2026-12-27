'use client'

// components/SiteHeader.tsx — turbousd.com's own header (menu, language picker, AMI's eye, Get ₸USD),
// rendered on every page (app/layout.tsx). The bar underneath carries this site's sections. It is generated
// from the main site's repo (tusd_web/scripts/chrome) into components/tusd-chrome.

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { TusdHeader } from './tusd-chrome'

const TABS = [
  { label: '₸USD Network', href: '/' },
  { label: 'The Device', href: '/node' },
  { label: 'My Node', href: '/my-node' },
]

export default function SiteHeader() {
  const pathname = usePathname() ?? '/'
  // /node is the device page; /node/<code> is someone's own node, which lives under "My Node"
  const isActive = (href: string) =>
    href === '/'
      ? pathname === '/'
      : href === '/node'
        ? pathname === '/node'
        : pathname === '/my-node' || (pathname.startsWith('/node/') && pathname.length > 6) || pathname.startsWith('/setup/')

  return (
    <TusdHeader
      site={{ label: '₸USD Network', href: '/' }}
      tabs={TABS.map((t) => ({ ...t, active: isActive(t.href) }))}
      Link={Link}
    />
  )
}
