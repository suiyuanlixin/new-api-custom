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

import { HeartbeatStrip } from '@/features/channel-status/components/heartbeat-history'

import type { getTokenGroupStatus } from '../api'

export type ApiKeyGroupHistoryState = {
  data?: Awaited<ReturnType<typeof getTokenGroupStatus>>['data']
  isPending: boolean
  isError: boolean
}

export function ApiKeyGroupHistory(props: {
  group: string
  descriptionId: string
  status: ApiKeyGroupHistoryState
}) {
  const { t } = useTranslation()
  const { data, isPending, isError } = props.status
  const histories = data?.histories
  const heartbeats =
    histories && Object.hasOwn(histories, props.group)
      ? histories[props.group]
      : undefined
  let emptyLabel: string | undefined
  if (isPending) {
    emptyLabel = t('Loading...')
  } else if (isError || !histories || (!heartbeats && !data?.complete)) {
    emptyLabel = t('Unable to load channel status')
  } else if (!heartbeats) {
    emptyLabel = t('Not monitored')
  }

  return (
    <HeartbeatStrip
      heartbeats={heartbeats}
      descriptionId={props.descriptionId}
      emptyLabel={emptyLabel}
      refreshWarning={isError && heartbeats?.length ? emptyLabel : undefined}
    />
  )
}
