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
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnnouncementDetail } from '@/components/announcement-detail'
import { PublicLayout } from '@/components/layout'
import { NotificationFeed } from '@/components/notification-feed'
import { Button } from '@/components/ui/button'
import { useNotifications } from '@/hooks/use-notifications'
import { cn } from '@/lib/utils'

export function NotificationReader() {
  const { t } = useTranslation()
  const { history } = useRouter()
  const navigate = useNavigate()
  const { tab, item } = useSearch({ from: '/notifications' })
  const feed = useNotifications({ tab: item ? 'announcements' : tab, item })

  function back() {
    if (history.canGoBack()) {
      history.back()
    } else if (item) {
      void navigate({
        to: '/notifications',
        search: { tab: 'announcements' },
        replace: true,
      })
    } else {
      void navigate({ to: '/', replace: true })
    }
  }

  return (
    <PublicLayout
      showNotifications={false}
      mainClassName={cn(
        'flex max-w-3xl flex-col gap-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:gap-4',
        !item &&
          'h-dvh min-h-[22rem] [@media(max-height:440px)]:gap-2 [@media(max-height:440px)]:pb-2'
      )}
    >
      <div className='bg-card rounded-panel shadow-panel sticky top-20 z-10 flex shrink-0 items-center gap-3 p-3 md:top-24 md:p-4 [@media(max-height:440px)]:static [@media(max-height:440px)]:p-1.5'>
        <Button
          type='button'
          variant='secondary'
          size='icon-lg'
          className='rounded-tile size-11'
          onClick={back}
          aria-label={t('Back')}
        >
          <ArrowLeft aria-hidden className='rtl:rotate-180' />
        </Button>
        <h1 className='text-lg font-semibold wrap-anywhere sm:text-xl'>
          {item ? t('Announcement Details') : t('Notification center')}
        </h1>
      </div>
      {item ? (
        <AnnouncementDetail
          entry={feed.activeAnnouncement}
          loading={feed.loading}
          error={feed.error}
        />
      ) : (
        <div className='bg-card rounded-panel shadow-panel flex min-h-0 min-w-0 flex-1 flex-col p-3 md:p-4 [@media(max-height:440px)]:p-2'>
          <NotificationFeed
            {...feed}
            fullPage
            onTabChange={(next) =>
              void navigate({
                to: '/notifications',
                search: { tab: next },
                replace: true,
              })
            }
          />
        </div>
      )}
    </PublicLayout>
  )
}
