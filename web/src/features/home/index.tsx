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
import { ArrowUp } from 'lucide-react'
import { motion, useTransform, type MotionStyle } from 'motion/react'
import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { Footer } from '@/components/layout/components/footer'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'
import { useTopNavLinks } from '@/hooks/use-top-nav-links'
import { useAuthStore } from '@/stores/auth-store'

import { ModelGallery, RequestFlow, Insights } from './chapter-content'
import { ChapterNavigation } from './chapters'
import { examples, SharedStage, type Sample } from './demo'
import { GatewayEntry } from './gateway-entry'
import { GatewayScene, Confetti, Spot } from './gateway-scene'
import { chapters, useChapters } from './use-chapters'

import '@fontsource-variable/jetbrains-mono/index.css'
import '@/styles/home.css'

function ChapterPanel({
  index,
  timeline,
  continuous,
  children,
}: {
  index: number
  timeline: ReturnType<typeof useChapters>
  continuous: boolean
  children: ReactNode
}) {
  const { id } = chapters[index]
  const { position, panelOffset } = timeline
  const y = useTransform(() => {
    const phase = position.get() - index
    const offset = panelOffset.get()
    return -Math.max(-1, Math.min(1, phase)) * 18 - (phase >= 0 ? offset : 0)
  })
  const opacity = useTransform(
    position,
    [index - 0.72, index - 0.3, index + 0.3, index + 0.72],
    [0, 1, 1, 0]
  )
  const pointerEvents = useTransform(position, (value) =>
    Math.abs(value - index) < 0.18 ? 'auto' : 'none'
  )
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-labelledby={`${id}-heading`}
      className='home-page focus:outline-none'
      style={{ '--chapter-index': index } as CSSProperties}
      onFocusCapture={(event) => {
        if (
          continuous &&
          event.currentTarget !== event.target &&
          event.target.matches(':focus-visible')
        ) {
          timeline.reveal(index, event.target)
        }
      }}
    >
      <motion.div
        className='home-inner'
        style={
          continuous
            ? { y, opacity, pointerEvents }
            : { y: 0, opacity: 1, pointerEvents: 'auto' }
        }
      >
        {children}
      </motion.div>
    </section>
  )
}

export function Home() {
  const { t } = useTranslation()
  const [model, setModel] = useState<Sample>(examples[0])
  const [failover, setFailover] = useState(false)
  const vertical = useMediaQuery('(width < 46rem)')
  const { status } = useStatus()
  const { systemName } = useSystemConfig()
  const signedIn = useAuthStore((state) => !!state.auth.user)
  const links = useTopNavLinks()
  const track = useRef<HTMLDivElement>(null)
  const reduce = useMediaQuery('(prefers-reduced-motion: reduce)')
  const timeline = useChapters(track, reduce)
  const { active, jump, settled } = timeline
  const continuous = !reduce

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
      mainClassName='home-main flex flex-1'
      headerProps={{
        className: 'home-header bg-transparent',
        containerClassName:
          'max-w-[calc(80rem+2rem)] md:max-w-[calc(80rem+3rem)] xl:max-w-[calc(80rem+4rem)]',
      }}
      footer={
        <Footer
          className='home-footer'
          trailing={
            <Button
              size='icon-lg'
              variant='secondary'
              className='size-11 rounded-full'
              aria-label={t('Back to the beginning')}
              title={t('Back to the beginning')}
              onClick={() => jump('intro')}
            >
              <ArrowUp aria-hidden />
            </Button>
          }
        />
      }
    >
      <motion.div
        ref={track}
        className='home-track'
        style={
          continuous
            ? ({ '--chapter-position': timeline.position } as MotionStyle)
            : undefined
        }
        data-continuous={continuous}
        data-chapter={chapters[active].id}
        data-settled={settled}
      >
        <Confetti />
        {continuous && (
          <GatewayScene
            position={timeline.position}
            readingOffset={timeline.readingOffset}
            vertical={vertical}
            model={model}
          />
        )}
        <ChapterNavigation current={active} jump={jump} />
        <SharedStage value={continuous}>
          <div className='home-pages'>
            <ChapterPanel index={0} timeline={timeline} continuous={continuous}>
              <div className='home-poster'>
                {examples.map((sample) => (
                  <Spot key={sample.id} sample={sample} />
                ))}
                <h1 id='intro-heading'>{systemName}</h1>
                <p>{t('One API, many models')}</p>
                <GatewayEntry endpoint={endpoint} destinations={destinations} />
              </div>
            </ChapterPanel>
            <ChapterPanel index={1} timeline={timeline} continuous={continuous}>
              <ModelGallery
                model={model}
                onSelect={setModel}
                showPricing={destinations.pricing}
                vertical={vertical}
              />
            </ChapterPanel>
            <ChapterPanel index={2} timeline={timeline} continuous={continuous}>
              <RequestFlow
                active={active === 2 && settled && continuous}
                vertical={vertical}
                model={model}
                failover={failover}
                onSwitch={setFailover}
              />
            </ChapterPanel>
            <ChapterPanel index={3} timeline={timeline} continuous={continuous}>
              <Insights
                model={model}
                failover={failover}
                destinations={destinations}
              />
            </ChapterPanel>
            <ChapterPanel index={4} timeline={timeline} continuous={continuous}>
              <div className='home-connect'>
                <div className='home-docked-spots' aria-hidden>
                  {examples.map((sample) => (
                    <Spot key={sample.id} sample={sample} />
                  ))}
                </div>
                <h2 id='connect-heading'>{t('One call away')}</h2>
                <GatewayEntry
                  endpoint={endpoint}
                  destinations={destinations}
                  model={model.id}
                />
              </div>
            </ChapterPanel>
          </div>
        </SharedStage>
      </motion.div>
    </PublicLayout>
  )
}
