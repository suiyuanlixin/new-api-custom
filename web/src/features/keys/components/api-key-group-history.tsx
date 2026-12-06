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
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { SideDrawerSection } from '@/components/drawer-layout'
import { HeartbeatHistory } from '@/features/channel-status/components/heartbeat-history'
import { requireServerSuccess } from '@/lib/server-error-message'

import { getTokenGroupStatus } from '../api'

export function ApiKeyGroupHistory({
  group,
  userId,
  teamId,
}: {
  group: string
  userId?: number
  teamId?: number
}) {
  const { t } = useTranslation()
  const { data, isPending, isError } = useQuery({
    queryKey: ['token-group-status', userId, teamId ?? 'personal', 'groups'],
    queryFn: async () =>
      requireServerSuccess(await getTokenGroupStatus(teamId)).data,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
    meta: { errorToast: false, errorRedirect: false },
  })
  const histories = isError ? undefined : data?.histories
  const heartbeats =
    histories && Object.hasOwn(histories, group) ? histories[group] : undefined
  let emptyLabel: string | undefined
  if (isPending) {
    emptyLabel = t('Loading...')
  } else if (!histories || (!heartbeats && !data?.complete)) {
    emptyLabel = t('Unable to load channel status')
  } else if (!heartbeats) {
    emptyLabel = t('Not monitored')
  }

  return (
    <SideDrawerSection className='mt-auto flex-row items-center gap-3'>
      <span className='max-w-2/5 shrink-0 text-sm font-medium'>
        {t('Channel status')}
      </span>
      <HeartbeatHistory
        key={group}
        name={group}
        heartbeats={heartbeats}
        compact
        emptyLabel={emptyLabel}
      />
    </SideDrawerSection>
  )
}
