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
import { memo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AnnouncementBody } from '@/components/announcement-body'
import { Button } from '@/components/ui/button'
import { IconBadge } from '@/components/ui/icon-badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useAnnouncements } from '@/features/dashboard/hooks/use-status-data'
import { getPreviewText } from '@/features/dashboard/lib/text'
import type { AnnouncementItem } from '@/features/dashboard/types'
import { getAnnouncementColorClass } from '@/lib/colors'
import { formatDateTimeObject } from '@/lib/time'
import { cn } from '@/lib/utils'

import { PanelWrapper } from '../ui/panel-wrapper'
import { AnnouncementDetailModal } from './announcement-detail-dialog'

const announcementTones = {
  default: 'bg-muted',
  ongoing: 'bg-tone-blue',
  success: 'bg-tone-green',
  warning: 'bg-tone-orange',
  error: 'bg-tone-red',
} as const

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
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<AnnouncementItem | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const handleAnnouncementClick = (item: AnnouncementItem) => {
    setSelectedAnnouncement(item)
    setIsDialogOpen(true)
  }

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
      <ScrollArea className='max-h-96 [&>[data-slot=scroll-area-viewport]]:max-h-[inherit]'>
        <ol
          aria-label={t('Announcements')}
          className='flex min-w-0 flex-col gap-2 p-1'
        >
          {list.map((item, idx) => (
            <li
              key={item.id ?? `announcement-${idx}`}
              className={cn(
                'flex items-start gap-2.5 p-3 sm:px-4 rounded-tile',
                announcementTones[item.type ?? 'default']
              )}
            >
              <AnnouncementStatusDot type={item.type} />
              <div className='min-w-0 flex-1'>
                <AnnouncementBody content={item.content} extra={item.extra} />
                <div className='mt-1 flex flex-wrap items-center gap-2'>
                  {item.publishDate && (
                    <time
                      dateTime={item.publishDate}
                      className='text-muted-foreground/60 text-xs'
                    >
                      {formatDateTimeObject(new Date(item.publishDate))}
                    </time>
                  )}
                  <Button
                    type='button'
                    size='xs'
                    variant='link'
                    className='ms-auto'
                    aria-haspopup='dialog'
                    aria-description={getPreviewText(item.content)}
                    onClick={() => handleAnnouncementClick(item)}
                  >
                    {t('Click for details')}
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </ScrollArea>

      <AnnouncementDetailModal
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        announcement={selectedAnnouncement}
      />
    </PanelWrapper>
  )
}
