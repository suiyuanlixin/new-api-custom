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
import { ArrowDown, ArrowUp, ArrowUpToLine } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { chapters, type Chapter } from './use-chapters'

type NavigationProps = {
  current: number
  jump: (id: Chapter) => void
}

export function ChapterNavigation({ current, jump }: NavigationProps) {
  const { t } = useTranslation()
  const last = current === chapters.length - 1
  let nextTitle = t('Explore the gateway')
  if (last) nextTitle = t('Back to the beginning')
  else if (current > 0) nextTitle = t(chapters[current + 1].labelKey)
  return (
    <nav
      data-home-nav=''
      className='home-nav'
      aria-label={t('Home sections')}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        const focused = chapters.findIndex(
          ({ id }) =>
            e.target instanceof HTMLAnchorElement && e.target.hash === `#${id}`
        )
        const start = focused < 0 ? current : focused
        const keyTargets: Record<string, number> = {
          Home: 0,
          End: chapters.length - 1,
          ArrowLeft: start - 1,
          ArrowUp: start - 1,
          PageUp: start - 1,
          ArrowRight: start + 1,
          ArrowDown: start + 1,
          PageDown: start + 1,
        }
        const index = keyTargets[e.key]
        if (index === undefined) return
        e.preventDefault()
        const target =
          chapters[Math.max(0, Math.min(index, chapters.length - 1))]
        jump(target.id)
        e.currentTarget
          .querySelector<HTMLAnchorElement>(`a[href="#${target.id}"]`)
          ?.focus({ preventScroll: true })
      }}
    >
      <div className='home-timeline'>
        {chapters.map(({ id, labelKey }, index) => (
          <a
            key={id}
            href={`#${id}`}
            aria-label={t(labelKey)}
            title={t(labelKey)}
            aria-current={current === index ? 'location' : undefined}
            onClick={(event) => {
              if (
                event.metaKey ||
                event.altKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.button !== 0
              ) {
                return
              }
              event.preventDefault()
              jump(id)
            }}
          >
            <span aria-hidden='true' />
          </a>
        ))}
      </div>
      <span className='home-caption text-muted-foreground text-sm font-medium'>
        {t(chapters[current].labelKey)}
      </span>
      <div className='home-arrows'>
        {current > 0 && (
          <Button
            size='icon-lg'
            variant='ghost'
            aria-label={t('Previous section')}
            onClick={() => jump(chapters[current - 1].id)}
          >
            <ArrowUp aria-hidden='true' />
          </Button>
        )}
        <Button
          size='lg'
          variant='ghost'
          aria-label={last ? t('Back to the beginning') : t('Next section')}
          className='rounded-tile h-11 min-w-11'
          onClick={() => jump(chapters[last ? 0 : current + 1].id)}
        >
          <span className='hidden sm:inline'>{nextTitle}</span>
          {last ? (
            <ArrowUpToLine aria-hidden='true' />
          ) : (
            <ArrowDown aria-hidden='true' />
          )}
        </Button>
      </div>
    </nav>
  )
}
