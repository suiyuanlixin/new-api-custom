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
import { Megaphone } from 'lucide-react'
import { memo } from 'react'
import { useTranslation } from 'react-i18next'

import { AnnouncementBody } from '@/components/announcement-body'
import {
  AnnouncementLink,
  AnnouncementTime,
} from '@/components/announcement-link'
import { IconBadge } from '@/components/ui/icon-badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useAnnouncements } from '@/features/dashboard/hooks/use-status-data'
import { getPreviewText } from '@/features/dashboard/lib/text'
import { getAnnouncementColorClass } from '@/lib/colors'
import { announcementTone } from '@/lib/notification'
import { cn } from '@/lib/utils'

import { PanelWrapper } from '../ui/panel-wrapper'

const AnnouncementStatusDot = memo(function AnnouncementStatusDot(props: {
  type?: string
}) {
  return (
    <span
      aria-hidden='true'
      className={cn(
        'mt-1.5 inline-block size-2 shrink-0 rounded-full',
        getAnnouncementColorClass(props.type)
      )}
    />
  )
})

export function AnnouncementsPanel() {
  const { t } = useTranslation()
  const { items: list, loading } = useAnnouncements()

  return (
    <PanelWrapper
      title={
        <span className='flex items-center gap-2'>
          <IconBadge tone='warning' size='sm'>
            <Megaphone />
          </IconBadge>
          {t('Announcements')}
        </span>
      }
      description={t('Latest platform updates and notices')}
      loading={loading}
      empty={!list.length}
      emptyMessage={t('No announcements at this time')}
      className='h-full'
      height={loading || !list.length ? 'h-32' : 'h-auto'}
      contentClassName='px-1.5 pb-1.5 md:px-2 md:pb-2'
    >
      <ScrollArea cardList className='max-h-96'>
        <ol
          aria-label={t('Announcements')}
          className='scroll-cards announcement-list flex min-w-0 flex-col gap-2 p-1'
        >
          {list.map((item, index) => (
            <li
              data-card-title={getPreviewText(item.content ?? '', 180)}
              key={item.id ?? `announcement-${index}`}
              className={cn(
                'rounded-tile flex items-start gap-2.5 p-3 sm:px-4',
                announcementTone(item.type)
              )}
            >
              <AnnouncementStatusDot type={item.type} />
              <div className='min-w-0 flex-1'>
                <AnnouncementBody content={item.content} extra={item.extra} />
                <div className='announcement-actions mt-1 flex flex-wrap items-center gap-2'>
                  <AnnouncementTime date={item.publishDate} />
                  <AnnouncementLink item={item} source='overview' />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </ScrollArea>
    </PanelWrapper>
  )
}
