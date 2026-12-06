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

import { StaticDataTable } from '@/components/data-table'
import { ErrorState } from '@/components/error-state'
import { Card, CardTitle, CardHeader, CardContent } from '@/components/ui/card'
import { useStatus } from '@/hooks/use-status'
import { formatQuota, formatTimestamp } from '@/lib/format'

import { useTeamData, type Entry } from './api'

export function PersonalTeamTransfers() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const enabled = status?.team_workspaces_enabled === true
  const query = useTeamData<(Entry & { team_id: number })[]>(
    '/transfers',
    enabled
  )
  if (!enabled) return null
  if (query.isError) {
    return (
      <ErrorState
        title={t('Team transfers')}
        onRetry={() => void query.refetch()}
      />
    )
  }
  if (!query.data?.length) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Team transfers')}</CardTitle>
      </CardHeader>
      <CardContent>
        <StaticDataTable
          data={query.data}
          getRowKey={(r) => r.id}
          columns={[
            {
              id: 'date',
              header: t('Time'),
              cell: (r) => formatTimestamp(r.created_at),
            },
            { id: 'team', header: t('Team'), cell: (r) => `#${r.team_id}` },
            {
              id: 'amount',
              header: t('Amount'),
              cell: (r) => formatQuota(-r.amount, t),
            },
          ]}
        />
      </CardContent>
    </Card>
  )
}
