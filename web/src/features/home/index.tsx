/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { motion, useMotionTemplate } from 'motion/react'
import { useRef } from 'react'

import { PublicLayout } from '@/components/layout'
import { Footer } from '@/components/layout/components/footer'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { useAuthStore } from '@/stores/auth-store'

import { ChapterContent } from './chapter-content'
import { ChapterNavigation } from './chapters'
import { GatewayScene } from './gateway-scene'
import { chapters, useChapters } from './use-chapters'

import '@/styles/home.css'

export function Home() {
  const { status } = useStatus()
  const { systemName } = useSystemConfig()
  const signedIn = useAuthStore((state) => !!state.auth.user)
  const links = useTopNavLinks()
  const track = useRef<HTMLDivElement>(null)
  const reduce = useMediaQuery('(prefers-reduced-motion: reduce)')
  const compact = useMediaQuery('(width < 60rem), (height < 37.5rem)')
  const continuous = !compact && !reduce
  const { active, progress, jump, scrollY } = useChapters(track, reduce)

  const maskPosition = useMotionTemplate`center ${scrollY}px`
  const address = status?.configured_server_address ?? status?.server_address
  const endpoint =
    typeof address === 'string' && address.trim()
      ? address
      : window.location.origin
  const docsLink =
    typeof status?.docs_link === 'string' && status.docs_link.trim()
  const docs =
    docsLink && /^(?:https?:\/\/|\/(?!\/))/i.test(docsLink) ? docsLink : '/docs'
  const destinations = {
    signedIn,
    register:
      !status?.self_use_mode_enabled && status?.register_enabled !== false,
    console: links.some((link) => link.href === '/dashboard'),
    pricing: links.some((link) => link.href === '/pricing'),
    status: links.some((link) => link.href === '/channel-status'),
    docs: links.some((link) => link.href === '/docs') ? docs : undefined,
  }

  return (
    <PublicLayout
      frame='unframed'
      overlayHeader
      mainClassName='home-main flex flex-1 px-4 md:px-6 xl:px-8'
      headerProps={{
        className: 'home-header',
        containerClassName:
          'max-w-[calc(80rem+2rem)] md:max-w-[calc(80rem+3rem)] xl:max-w-[calc(80rem+4rem)]',
      }}
      footer={<Footer />}
    >
      <div ref={track} className='home-track' data-continuous={continuous}>
        {continuous && (
          <div
            className='home-stage home-surface rounded-hero shadow-panel'
            aria-hidden='true'
          >
            <GatewayScene progress={progress} />
          </div>
        )}
        <ChapterNavigation current={active} jump={jump} />
        <motion.div
          className='home-pages'
          style={continuous ? { maskPosition } : undefined}
        >
          {chapters.map(({ id }, index) => (
            <section
              key={id}
              id={id}
              tabIndex={-1}
              aria-labelledby={`${id}-heading`}
              className='home-page home-surface rounded-hero focus:outline-none'
            >
              <ChapterContent
                id={id}
                systemName={systemName}
                endpoint={endpoint}
                destinations={destinations}
              />
              {!continuous && <GatewayScene frame={index} />}
            </section>
          ))}
        </motion.div>
      </div>
    </PublicLayout>
  )
}
