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
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { SectionPageHeader } from '@/components/layout/components/section-page-header'
import { NotificationFeed } from '@/components/notification-feed'
import { PageBackButton } from '@/components/ui/workspace-page'
import { useNotifications } from '@/hooks/use-notifications'

export function NotificationReader() {
  const { t } = useTranslation()
  const { history } = useRouter()
  const navigate = useNavigate()
  const { tab } = useSearch({ from: '/notifications' })
  const feed = useNotifications({ tab })

  function back() {
    if (history.canGoBack()) {
      history.back()
    } else {
      void navigate({ to: '/', replace: true })
    }
  }

  return (
    <PublicLayout
      showNotifications={false}
      mainClassName='flex h-dvh min-h-[22rem] max-w-3xl flex-col gap-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:gap-4 [@media(max-height:440px)]:gap-2 [@media(max-height:440px)]:pb-2'
    >
      <SectionPageHeader
        title={t('Notification center')}
        actions={<PageBackButton className='max-md:min-h-11' onClick={back} />}
      />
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
    </PublicLayout>
  )
}
