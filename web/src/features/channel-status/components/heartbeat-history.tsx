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
import { ChevronRight } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { textColorMap, type StatusVariant } from '@/components/status-badge'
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
// The picker strip is a short, chunky meter: fewer, wider cells in a narrower
// track. The dashboard history keeps the full 60-check window.
const STRIP_SLOTS = 16

function getRecentHeartbeats(
  heartbeats?: UptimeHeartbeat[],
  slots = HISTORY_SLOTS
) {
  const occurrences = new Map<string, number>()
  return (heartbeats ?? []).slice(-slots).map((heartbeat) => {
    const occurrence = occurrences.get(heartbeat.time) ?? 0
    occurrences.set(heartbeat.time, occurrence + 1)
    // Preserve retained cells and keyboard focus when the check window rolls.
    return { ...heartbeat, key: JSON.stringify([heartbeat.time, occurrence]) }
  })
}

function EmptyHeartbeatSlots(props: { count: number }) {
  // Blank slots are not observations and must not depict an unknown check.
  return Array.from({ length: props.count }, (_, index) => (
    <span
      key={`empty-${index}`}
      className='bg-muted rounded-row h-1'
      aria-hidden='true'
    />
  ))
}

// Compact height scale for the picker's one-line track; every state stays distinct.
const STRIP_BAR_HEIGHT: Partial<Record<StatusVariant, string>> = {
  success: 'h-2.5',
  warning: 'h-2',
  info: 'h-1.5',
  danger: 'h-1',
  neutral: 'h-0.5',
}

// Use no nested buttons or focus stops inside the group picker. The parent
// control references the latest check (or the empty state) as its description.
export function HeartbeatStrip(props: {
  heartbeats?: UptimeHeartbeat[]
  descriptionId: string
  emptyLabel?: string
  refreshWarning?: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const heartbeats = getRecentHeartbeats(props.heartbeats, STRIP_SLOTS)
  const latest = heartbeats.at(-1)
  const emptyMessage = props.emptyLabel ?? t('No heartbeat history available')
  const latestStatus = latest ? getMonitorStatus(latest.status) : null

  return (
    <span className='block w-full min-w-0'>
      {/* Decorative: the hidden description below announces the same status. */}
      <span
        aria-hidden='true'
        className='flex h-4 w-full min-w-0 items-center justify-between gap-3 text-xs leading-4'
      >
        <span
          className={cn(
            'flex min-w-0 items-center gap-1.5 truncate',
            latestStatus
              ? textColorMap[latestStatus.variant]
              : 'text-muted-foreground'
          )}
        >
          <span
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              latestStatus ? latestStatus.color : 'bg-muted-foreground/75'
            )}
          />
          <span className='truncate'>
            {latestStatus ? t(latestStatus.labelKey) : emptyMessage}
          </span>
        </span>
        <span
          data-heartbeat-strip='true'
          title={props.refreshWarning ?? (latest ? undefined : emptyMessage)}
          className='grid h-2.5 w-20 shrink-0 grid-cols-[repeat(16,minmax(0,1fr))] items-end gap-px'
        >
          <EmptyHeartbeatSlots count={STRIP_SLOTS - heartbeats.length} />
          {heartbeats.map((heartbeat) => {
            const status = getMonitorStatus(heartbeat.status)
            const time = new Date(heartbeat.time)
            const timeLabel = Number.isFinite(time.getTime())
              ? time.toLocaleString(locale)
              : t('Unknown')
            const label = t('{{time}} · {{status}}', {
              time: timeLabel,
              status: t(status.labelKey),
            })
            return (
              <span
                key={heartbeat.key}
                className={cn(
                  'rounded-row w-full',
                  status.color,
                  STRIP_BAR_HEIGHT[status.variant]
                )}
                title={
                  props.refreshWarning
                    ? `${label} / ${props.refreshWarning}`
                    : label
                }
              />
            )
          })}
        </span>
      </span>
      <span id={props.descriptionId} hidden>
        {latest
          ? `${t('Latest check')}: ${t(getMonitorStatus(latest.status).labelKey)}`
          : emptyMessage}
        {latest && props.refreshWarning && ` / ${props.refreshWarning}`}
      </span>
    </span>
  )
}

export function HeartbeatHistory(props: {
  name: string
  heartbeats?: UptimeHeartbeat[]
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const helpId = useId()
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const historyTitle = t('Heartbeat history for {{name}}', { name: props.name })
  const heartbeats = getRecentHeartbeats(props.heartbeats).map((heartbeat) => {
    const status = getMonitorStatus(heartbeat.status)
    const time = new Date(heartbeat.time)
    const validTime = Number.isFinite(time.getTime())
    const timeLabel = validTime ? time.toLocaleString(locale) : t('Unknown')
    const hasPing =
      typeof heartbeat.ping === 'number' &&
      Number.isFinite(heartbeat.ping) &&
      heartbeat.ping >= 0
    const details = (
      <>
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
      </>
    )
    return { ...heartbeat, statusInfo: status, timeLabel, details }
  })
  const focusedIndex = heartbeats.findIndex(
    (heartbeat) => heartbeat.key === focusedKey
  )
  const activeIndex = focusedIndex >= 0 ? focusedIndex : heartbeats.length - 1
  const selectedIndex = heartbeats.findIndex((item) => item.key === selectedKey)
  const detailIndex = selectedIndex >= 0 ? selectedIndex : heartbeats.length - 1
  const detail = heartbeats[detailIndex]

  return (
    <div className='flex min-w-0 flex-col gap-1'>
      <div className='text-muted-foreground flex items-center justify-between gap-2 text-xs'>
        <span>
          {t('Recent {{count}} checks', { count: heartbeats.length })}
        </span>
        {heartbeats.length === 0 && <span>{t('No record')}</span>}
      </div>
      <p id={helpId} className='sr-only'>
        {t('Use the arrow keys to inspect each check.')}
      </p>
      <div
        role='group'
        aria-label={historyTitle}
        aria-describedby={heartbeats.length > 0 ? helpId : undefined}
        className='grid h-8 grid-cols-[repeat(60,minmax(0,1fr))] items-center gap-px @min-[22rem]:gap-0.5'
      >
        {Array.from(
          { length: HISTORY_SLOTS - heartbeats.length },
          (_, index) => (
            <span
              key={`empty-${index}`}
              className='bg-foreground/10 h-6 rounded-full'
              aria-hidden='true'
            />
          )
        )}
        {heartbeats.map((heartbeat, index) => {
          const tooltipId = `${helpId}-check-${index}`
          return (
            <Tooltip key={heartbeat.key}>
              <TooltipTrigger
                render={
                  <Button
                    variant={null}
                    className='group/check h-8 w-full min-w-0 rounded-full p-0 focus-visible:ring-2'
                  >
                    <span
                      aria-hidden='true'
                      className={cn(
                        'h-6 w-full rounded-full transition-transform duration-150 group-hover/check:scale-y-110 group-focus-visible/check:scale-y-110 motion-reduce:transition-none',
                        heartbeat.statusInfo.color,
                        heartbeat.status === 2 && 'h-4',
                        heartbeat.status === 3 && 'h-5'
                      )}
                    />
                  </Button>
                }
                ref={(node) => {
                  buttons.current[index] = node
                }}
                tabIndex={index === activeIndex ? 0 : -1}
                aria-label={t('{{time}} · {{status}}', {
                  time: heartbeat.timeLabel,
                  status: t(heartbeat.statusInfo.labelKey),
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
              />
              <TooltipContent
                id={tooltipId}
                role='tooltip'
                className='flex-col items-start gap-1'
              >
                {heartbeat.details}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
      {heartbeats.length === 0 ? (
        <p className='text-muted-foreground text-xs'>
          {t('No heartbeat history available')}
        </p>
      ) : (
        <div className='text-muted-foreground flex items-center justify-between gap-2 text-xs'>
          <span>{t('Past')}</span>
          <Dialog
            title={historyTitle}
            titleClassName='pe-8 wrap-anywhere'
            contentClassName='sm:max-w-sm'
            onOpenChange={(open) => {
              if (open) setSelectedKey(heartbeats.at(-1)?.key ?? null)
            }}
            trigger={
              <Button
                size='sm'
                variant='ghost'
                aria-label={historyTitle}
                className='text-primary h-auto min-h-8 min-w-0 shrink px-2 text-xs wrap-anywhere whitespace-normal any-pointer-coarse:min-h-12'
              >
                {t('Latest check')}
                <ChevronRight aria-hidden className='size-4' />
              </Button>
            }
          >
            <div
              role='status'
              aria-atomic='true'
              className='bg-muted rounded-tile flex flex-col gap-2 p-4 wrap-anywhere tabular-nums'
            >
              <detail.statusInfo.icon
                aria-hidden
                className={cn(
                  'size-6',
                  textColorMap[detail.statusInfo.variant]
                )}
              />
              {detail.details}
            </div>
            <div className='mt-3 grid grid-cols-2 gap-2'>
              <Button
                variant='outline'
                className='h-auto min-h-12 whitespace-normal'
                disabled={detailIndex === 0}
                onClick={() => setSelectedKey(heartbeats[detailIndex - 1].key)}
              >
                {t('Previous')}
              </Button>
              <Button
                variant='outline'
                className='h-auto min-h-12 whitespace-normal'
                disabled={detailIndex === heartbeats.length - 1}
                onClick={() => setSelectedKey(heartbeats[detailIndex + 1].key)}
              >
                {t('Next')}
              </Button>
            </div>
          </Dialog>
        </div>
      )}
    </div>
  )
}
