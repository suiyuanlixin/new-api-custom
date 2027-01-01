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
import { useTranslation } from 'react-i18next'

import { AnnouncementBody } from '@/components/announcement-body'
import { AnnouncementTime } from '@/components/announcement-time'
import { ScrollArea } from '@/components/ui/scroll-area'
import { getPreviewText } from '@/features/dashboard/lib/text'
import { getAnnouncementColorClass } from '@/lib/colors'
import type { NotificationEntry } from '@/lib/notification'
import { cn } from '@/lib/utils'

export function AnnouncementTimeline(props: {
  items: NotificationEntry[]
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <ScrollArea cardList className={props.className}>
      <ol
        aria-label={t('Timeline')}
        className='scroll-cards flex min-w-0 flex-col gap-2'
      >
        {props.items.map((item, index) => (
          <li
            key={item.id ?? `announcement-${index}`}
            data-slot='timeline-card'
            data-card-title={getPreviewText(
              item.title || item.content || item.extra || '',
              180
            )}
            className={cn(
              'bg-tone-blue rounded-tile flex min-w-0 items-start gap-2.5 p-3 wrap-anywhere sm:px-4',
              item.type === 'warning' && 'bg-tone-orange',
              item.type === 'error' && 'bg-tone-red'
            )}
          >
            <span
              aria-hidden
              data-slot='timeline-marker'
              className={cn(
                'mt-2 size-2 shrink-0 rounded-full',
                item.type === 'success'
                  ? 'bg-primary'
                  : getAnnouncementColorClass(item.type)
              )}
            />
            <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
              {item.title && (
                <h3 className='text-sm font-semibold'>{item.title}</h3>
              )}
              <AnnouncementBody content={item.content} extra={item.extra} />
              <AnnouncementTime date={item.publishDate} />
            </div>
          </li>
        ))}
      </ol>
    </ScrollArea>
  )
}
