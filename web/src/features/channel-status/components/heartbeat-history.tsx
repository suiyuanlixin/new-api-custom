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
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { UptimeHeartbeat } from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import { getMonitorStatus } from '../status'

const HISTORY_SLOTS = 60

export function HeartbeatHistory(props: {
  name: string
  heartbeats?: UptimeHeartbeat[]
  compact?: boolean
  emptyLabel?: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const helpId = useId()
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  // Older frontends/backends may omit history. Blank slots are not observations.
  const occurrences = new Map<string, number>()
  const heartbeats = (props.heartbeats ?? [])
    .slice(-HISTORY_SLOTS)
    .map((heartbeat) => {
      const occurrence = occurrences.get(heartbeat.time) ?? 0
      occurrences.set(heartbeat.time, occurrence + 1)
      // Preserve retained cells and keyboard focus when the 60-check window rolls.
      return { ...heartbeat, key: JSON.stringify([heartbeat.time, occurrence]) }
    })
  const focusedIndex = heartbeats.findIndex(
    (heartbeat) => heartbeat.key === focusedKey
  )
  const activeIndex = focusedIndex >= 0 ? focusedIndex : heartbeats.length - 1

  const emptyMessage = props.emptyLabel ?? t('No heartbeat history available')

  return (
    <div className={props.compact ? 'min-w-0 flex-1' : 'space-y-2'}>
      {!props.compact && (
        <div className='text-muted-foreground flex items-center justify-between gap-2 text-xs'>
          <span>
            {t('Recent {{count}} checks', { count: heartbeats.length })}
          </span>
          {heartbeats.length === 0 && <span>{t('No record')}</span>}
        </div>
      )}
      {heartbeats.length > 0 && (
        <p id={helpId} className='sr-only'>
          {t('Use the arrow keys to inspect each check.')}
        </p>
      )}
      <div
        role='group'
        aria-label={t('Heartbeat history for {{name}}', { name: props.name })}
        aria-describedby={helpId}
        title={
          props.compact && heartbeats.length === 0 ? emptyMessage : undefined
        }
        className={cn(
          'grid h-6 grid-cols-[repeat(60,minmax(0,1fr))] items-end gap-[2px]',
          props.compact && 'gap-px sm:gap-[2px]'
        )}
      >
        {Array.from(
          { length: HISTORY_SLOTS - heartbeats.length },
          (_, index) => (
            <span
              key={`empty-${index}`}
              className='bg-muted rounded-row h-1'
              aria-hidden='true'
            />
          )
        )}
        {heartbeats.map((heartbeat, index) => {
          const status = getMonitorStatus(heartbeat.status)
          const time = new Date(heartbeat.time)
          const validTime = Number.isFinite(time.getTime())
          const timeLabel = validTime
            ? time.toLocaleString(locale)
            : t('Unknown')
          const hasPing =
            typeof heartbeat.ping === 'number' &&
            Number.isFinite(heartbeat.ping) &&
            heartbeat.ping >= 0
          const tooltipId = `${helpId}-check-${index}`
          return (
            <Tooltip key={heartbeat.key}>
              <TooltipTrigger
                render={
                  <Button
                    type='button'
                    shape='row'
                    variant={null}
                    className='h-full w-full min-w-0 items-end border-0 bg-transparent p-0 focus-visible:ring-2'
                  />
                }
                ref={(node) => {
                  buttons.current[index] = node
                }}
                tabIndex={index === activeIndex ? 0 : -1}
                aria-label={t('{{time}} · {{status}}', {
                  time: timeLabel,
                  status: t(status.labelKey),
                })}
                aria-describedby={tooltipId}
                onFocus={() => setFocusedKey(heartbeat.key)}
                onKeyDown={(event) => {
                  let target = index
                  if (event.key === 'ArrowLeft') {
                    target = Math.max(0, index - 1)
                  } else if (event.key === 'ArrowRight') {
                    target = Math.min(heartbeats.length - 1, index + 1)
                  } else if (event.key === 'Home') {
                    target = 0
                  } else if (event.key === 'End') {
                    target = heartbeats.length - 1
                  } else {
                    return
                  }
                  event.preventDefault()
                  buttons.current[target]?.focus()
                }}
              >
                <span
                  aria-hidden='true'
                  className={cn(
                    'rounded-row pointer-events-none w-full origin-bottom group-hover/button:scale-y-110 group-focus-visible/button:scale-y-110 motion-safe:transition-transform',
                    status.barClassName
                  )}
                />
              </TooltipTrigger>
              <TooltipContent
                id={tooltipId}
                role='tooltip'
                className='flex-col items-start gap-1'
              >
                <span className='font-medium'>{t(status.labelKey)}</span>
                {validTime ? (
                  <time dateTime={heartbeat.time}>{timeLabel}</time>
                ) : (
                  <span>{timeLabel}</span>
                )}
                {hasPing && (
                  <span>
                    {t('Response time: {{duration}}', {
                      duration: `${formatNumber(heartbeat.ping, locale)} ms`,
                    })}
                  </span>
                )}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
      {heartbeats.length === 0 ? (
        <p
          id={helpId}
          className={
            props.compact ? 'sr-only' : 'text-muted-foreground text-xs'
          }
        >
          {emptyMessage}
        </p>
      ) : (
        !props.compact && (
          <div className='text-muted-foreground flex justify-between text-[10px]'>
            <span>{t('Past')}</span>
            <span>{t('Latest check')}</span>
          </div>
        )
      )}
    </div>
  )
}
