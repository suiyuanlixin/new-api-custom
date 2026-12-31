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
import { Link, useRouter } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { getPreviewText } from '@/features/dashboard/lib/text'
import {
  announcementReturn,
  getAnnouncementKey,
  type AnnouncementSource,
  type NotificationEntry,
} from '@/lib/notification'
import { formatDate, formatDateTimeObject } from '@/lib/time'

export function AnnouncementTime(props: { date?: string | Date }) {
  if (!props.date) return null
  const date = new Date(props.date)
  if (Number.isNaN(date.valueOf())) return null
  return (
    <time
      dateTime={date.toISOString()}
      title={formatDateTimeObject(date)}
      className='text-muted-foreground text-xs tabular-nums'
    >
      {formatDate(date.getTime() / 1000)}
    </time>
  )
}

export function AnnouncementLink(props: {
  item: NotificationEntry
  source: AnnouncementSource
}) {
  const { t } = useTranslation()
  const { history } = useRouter()
  const item = getAnnouncementKey(props.item)
  return (
    <Button
      role='link'
      size='sm'
      variant='ghost'
      className='text-primary hover:bg-card/70 ms-auto h-auto min-h-8 max-w-full text-xs whitespace-normal'
      aria-description={getPreviewText(props.item.content ?? '')}
      render={
        <Link
          to='/notifications'
          search={{ tab: 'announcements', item }}
          ref={(element) => {
            const previous = announcementReturn.get(history)
            if (
              !element ||
              previous?.source !== props.source ||
              previous.item !== item ||
              previous.key !== history.location.state.__TSR_key
            ) {
              return
            }
            const viewport = element.closest<HTMLElement>(
              '[data-slot=scroll-area-viewport]'
            )
            const frame = requestAnimationFrame(() => {
              if (!element.isConnected) return
              announcementReturn.delete(history)
              window.scrollTo({ top: previous.pageY, behavior: 'instant' })
              if (viewport) viewport.scrollTop = previous.offset
              element.focus({ preventScroll: true })
            })
            return () => cancelAnimationFrame(frame)
          }}
          onClick={(event) => {
            if (
              event.ctrlKey ||
              event.metaKey ||
              event.altKey ||
              event.shiftKey ||
              event.button !== 0
            ) {
              return
            }
            const viewport = event.currentTarget.closest<HTMLElement>(
              '[data-slot=scroll-area-viewport]'
            )
            announcementReturn.set(history, {
              source: props.source,
              key: history.location.state.__TSR_key,
              item,
              offset: viewport?.scrollTop ?? 0,
              pageY: window.scrollY,
            })
          }}
        />
      }
    >
      {t('Click for details')}
      <ArrowUpRight aria-hidden className='size-3.5' />
    </Button>
  )
}
