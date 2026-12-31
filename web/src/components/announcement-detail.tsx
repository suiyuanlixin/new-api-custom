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
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { RichContent } from '@/components/rich-content'
import { announcementTone, type NotificationEntry } from '@/lib/notification'
import { formatDateTimeObject } from '@/lib/time'
import { cn } from '@/lib/utils'

export function AnnouncementDetail(props: {
  entry?: NotificationEntry
  loading: boolean
  error: boolean
}) {
  const { t } = useTranslation()
  const entry = props.entry
  if (props.loading) return <LoadingState />
  if (props.error) {
    return (
      <ErrorState
        title={t('Failed to load')}
        className='bg-card rounded-panel'
      />
    )
  }
  if (!entry) {
    return (
      <EmptyState
        icon={Megaphone}
        title={t('This announcement is no longer available.')}
        className='bg-card rounded-panel'
      />
    )
  }
  const date = entry.publishDate ? new Date(entry.publishDate) : undefined
  return (
    <article
      className='bg-card rounded-panel shadow-panel flex min-w-0 flex-col gap-4 p-4 wrap-anywhere md:p-6'
      data-page-motion='article'
    >
      {date && !Number.isNaN(date.valueOf()) && (
        <time
          className={cn(
            'rounded-control text-muted-foreground w-fit px-3 py-2 text-xs tabular-nums',
            announcementTone(entry.type)
          )}
          dateTime={date.toISOString()}
        >
          {t('Published:')} {formatDateTimeObject(date)}
        </time>
      )}
      {entry.title && <h2 className='text-xl font-semibold'>{entry.title}</h2>}
      <RichContent breaks content={entry.content ?? ''} />
      {entry.extra && (
        <section
          className={cn(
            'rounded-tile flex flex-col gap-2 p-4',
            announcementTone(entry.type)
          )}
        >
          <h2 className='font-semibold'>{t('Additional Information')}</h2>
          <RichContent breaks content={entry.extra} />
        </section>
      )}
    </article>
  )
}
