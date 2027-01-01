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
import { History, Megaphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnnouncementTimeline } from '@/components/announcement-timeline'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { RichContent } from '@/components/rich-content'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import type { NotificationEntry, NotificationTab } from '@/lib/notification'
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

export function NotificationFeed(
  props: NotificationFeedProps & { fullPage?: boolean }
) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const categories = [
    {
      value: 'notice',
      label: t('Site notice'),
      icon: Megaphone,
      count: props.unreadNoticeCount,
    },
    {
      value: 'announcements',
      label: t('Timeline'),
      icon: History,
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
      <TabsList className='[&_[data-slot=tabs-indicator]]:bg-primary grid w-full shrink-0 grid-cols-2 gap-1 rounded-full p-1 group-data-horizontal/tabs:h-auto [&_[data-slot=tabs-indicator]]:rounded-full'>
        {categories.map(({ value, label, icon: Icon, count }) => (
          <TabsTrigger
            key={value}
            value={value}
            className='data-active:bg-primary data-active:text-primary-foreground min-h-10 min-w-0 rounded-full px-2 py-2 leading-5 wrap-anywhere whitespace-normal'
          >
            <Icon aria-hidden className='shrink-0' />
            <span>{label}</span>
            {!!count && (
              <span
                aria-hidden
                className='bg-card text-primary min-w-5 rounded-full px-1 text-xs font-semibold tabular-nums'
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
              icon={Megaphone}
              className='min-h-32 p-2'
            />
          ))}
      </TabsContent>
      <TabsContent
        value='announcements'
        className={cn(
          'min-h-0 min-w-0',
          !props.fullPage &&
            'max-h-[min(28.75rem,calc(var(--available-height)-9.25rem))]'
        )}
      >
        {pending ??
          (props.announcements.length ? (
            <AnnouncementTimeline
              items={props.announcements}
              className={props.fullPage ? 'h-full' : 'max-h-[inherit]'}
            />
          ) : (
            <EmptyState
              title={t('No messages yet')}
              icon={History}
              className='bg-muted rounded-tile min-h-40 p-4'
            />
          ))}
      </TabsContent>
    </Tabs>
  )
}
