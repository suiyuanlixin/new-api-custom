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
import { History } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnnouncementTimeline } from '@/components/announcement-timeline'
import { IconBadge } from '@/components/ui/icon-badge'
import { useAnnouncements } from '@/features/dashboard/hooks/use-status-data'

import { PanelWrapper } from '../ui/panel-wrapper'

export function AnnouncementsPanel() {
  const { t } = useTranslation()
  const { items, loading } = useAnnouncements()
  return (
    <PanelWrapper
      title={
        <span className='flex items-center gap-2'>
          <IconBadge tone='primary' size='sm'>
            <History />
          </IconBadge>
          {t('Timeline')}
        </span>
      }
      description={t('Latest platform updates and notices')}
      loading={loading}
      empty={!items.length}
      emptyMessage={t('No messages yet')}
      className='h-full'
      height={loading || !items.length ? 'h-32' : 'h-auto'}
      contentClassName='px-2.5 pb-2.5 md:px-3 md:pb-3'
    >
      <AnnouncementTimeline items={items} className='max-h-96' />
    </PanelWrapper>
  )
}
