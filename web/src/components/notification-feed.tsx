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
import { Bell, Megaphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  AnnouncementLink,
  AnnouncementTime,
} from '@/components/announcement-link'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { RichContent } from '@/components/rich-content'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getPreviewText } from '@/features/dashboard/lib/text'
import { toIntlLocale } from '@/i18n/languages'
import { getAnnouncementColorClass } from '@/lib/colors'
import { formatNumber } from '@/lib/format'
import {
  announcementTone,
  type NotificationEntry,
  type NotificationTab,
} from '@/lib/notification'
import { cn } from '@/lib/utils'

export type NotificationFeedProps = {
  activeTab: NotificationTab
  onTabChange: (tab: NotificationTab) => void
  unreadNoticeCount?: number
  unreadAnnouncementsCount?: number
  notice: string
  announcements: NotificationEntry[]
  loading: boolean
  error?: boolean
}

function Timeline(props: {
  announcements: NotificationEntry[]
  fullPage: boolean
}) {
  const { t } = useTranslation()
  if (!props.announcements.length) {
    return (
      <EmptyState
        title={t('No system announcements')}
        icon={Megaphone}
        className='bg-muted rounded-tile min-h-40 p-4'
      />
    )
  }
  return (
    <ScrollArea
      cardList
      className={props.fullPage ? 'h-full' : 'max-h-[inherit]'}
    >
      <ol
        aria-label={t('Announcements')}
        className='scroll-cards flex flex-col gap-2'
      >
        {props.announcements.map((item, index) => {
          const [first, ...lines] = (item.content ?? '').trim().split(/\r?\n/)
          const title =
            getPreviewText(item.title || first, 96) || t('Announcement Details')
          const body = item.title ? item.content : lines.join('\n')
          const preview = getPreviewText(
            [body, item.extra].filter(Boolean).join(' '),
            180
          )
          return (
            <li
              data-card-title={title}
              key={item.id ?? `announcement-${index}`}
              className={cn(
                'rounded-tile flex min-w-0 flex-col gap-1.5 p-3 wrap-anywhere',
                announcementTone(item.type)
              )}
            >
              <div className='flex items-start gap-2'>
                <span
                  aria-hidden
                  className={cn(
                    'mt-1.5 size-2 shrink-0 rounded-full',
                    getAnnouncementColorClass(item.type)
                  )}
                />
                <h3 className='line-clamp-2 text-sm leading-5 font-semibold'>
                  {title}
                </h3>
              </div>
              {preview && (
                <p className='text-muted-foreground line-clamp-2 ps-4 text-sm leading-5'>
                  {preview}
                </p>
              )}
              <div className='announcement-actions flex flex-wrap items-center gap-1 ps-4'>
                <AnnouncementTime date={item.publishDate} />
                <AnnouncementLink
                  item={item}
                  source={props.fullPage ? 'page' : 'popover'}
                />
              </div>
            </li>
          )
        })}
      </ol>
    </ScrollArea>
  )
}

export function NotificationFeed(
  props: NotificationFeedProps & { fullPage?: boolean }
) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const categories = [
    {
      value: 'notice',
      label: t('Site notice'),
      icon: Bell,
      count: props.unreadNoticeCount,
    },
    {
      value: 'announcements',
      label: t('Timeline'),
      icon: Megaphone,
      count: props.unreadAnnouncementsCount,
    },
  ] as const
  let pending
  if (props.loading) pending = <LoadingState className='min-h-40' />
  else if (props.error) {
    pending = (
      <ErrorState
        title={t('Failed to load')}
        className='bg-muted rounded-tile min-h-40 p-3'
      />
    )
  }
  return (
    <Tabs
      value={props.activeTab}
      onValueChange={(tab) => {
        if (tab === 'notice' || tab === 'announcements') props.onTabChange(tab)
      }}
      className={cn('min-h-0 min-w-0 gap-3', props.fullPage && 'flex-1')}
    >
      <TabsList className='rounded-tile grid w-full shrink-0 grid-cols-2 gap-1 p-1 group-data-horizontal/tabs:h-auto'>
        {categories.map(({ value, label, icon: Icon, count }) => (
          <TabsTrigger
            key={value}
            value={value}
            className='rounded-control min-h-9 min-w-0 px-1 py-1.5 leading-5 wrap-anywhere whitespace-normal'
          >
            <Icon aria-hidden className='shrink-0' />
            <span>{label}</span>
            {!!count && (
              <span
                aria-hidden
                className='bg-card text-primary rounded-inset min-w-5 px-1 text-xs font-semibold tabular-nums'
              >
                {formatNumber(count, locale)}
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent
        value='notice'
        className='no-scrollbar rounded-tile bg-muted focus-visible:ring-ring before:from-muted after:from-muted min-h-0 min-w-0 scroll-py-4 overflow-y-auto overscroll-contain px-4 wrap-anywhere before:pointer-events-none before:sticky before:top-0 before:z-10 before:block before:h-4 before:bg-linear-to-b after:pointer-events-none after:sticky after:bottom-0 after:block after:h-4 after:bg-linear-to-t focus-visible:ring-2'
      >
        {pending ??
          (props.notice ? (
            <RichContent
              breaks
              content={props.notice}
              className='text-sm leading-6 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0'
            />
          ) : (
            <EmptyState
              title={t('No announcements at this time')}
              icon={Bell}
              className='min-h-32 p-2'
            />
          ))}
      </TabsContent>
      <TabsContent
        value='announcements'
        className={cn(
          'min-h-0 min-w-0',
          !props.fullPage &&
            'max-h-[min(26rem,calc(var(--available-height)-8.5rem))]'
        )}
      >
        {pending ?? (
          <Timeline
            announcements={props.announcements}
            fullPage={Boolean(props.fullPage)}
          />
        )}
      </TabsContent>
    </Tabs>
  )
}
