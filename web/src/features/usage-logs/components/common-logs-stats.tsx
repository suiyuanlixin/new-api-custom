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

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatLogQuota } from '@/lib/format'
import { requireServerSuccess } from '@/lib/server-error-message'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { getTeamLogStats, getLogStats, getUserLogStats } from '../api'
import { DEFAULT_LOG_STATS } from '../constants'
import { buildApiParams } from '../lib/utils'
import { useLogsRoute } from '../workspace-route'
import { useLogsViewScope, useUsageLogsContext } from './usage-logs-provider'

function StatBadge(props: {
  label: string
  value: string | number
  accent: string
}) {
  return (
    <span
      className={cn(
        'inline-flex min-h-7 items-center gap-1.5 rounded-control px-2.5 py-1 text-xs',
        props.accent
      )}
    >
      <span className='text-muted-foreground'>{props.label}</span>
      <span className='text-foreground font-semibold tabular-nums'>
        {props.value}
      </span>
    </span>
  )
}

export function CommonLogsStats() {
  const { t } = useTranslation()
  const uid = useAuthStore((s) => s.auth.user?.id)
  const { isAdminView: isAdmin, teamId } = useLogsViewScope()
  const route = useLogsRoute()
  const searchParams = route.useSearch()
  const { sensitiveVisible } = useUsageLogsContext()

  const {
    data: stats,
    isError,
    isFetching,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['usage-logs-stats', isAdmin, uid, teamId, searchParams],
    queryFn: async () => {
      const params = buildApiParams({
        page: 1,
        pageSize: 1,
        searchParams,
        columnFilters: [],
        isAdmin,
      })

      const personalStats = isAdmin ? getLogStats : getUserLogStats
      const result = requireServerSuccess(
        teamId
          ? await getTeamLogStats(teamId, params, isAdmin)
          : await personalStats(params)
      )

      return result.success
        ? result.data || DEFAULT_LOG_STATS
        : DEFAULT_LOG_STATS
    },
    placeholderData: (previousData, prev) =>
      prev?.queryKey[1] === isAdmin &&
      prev.queryKey[2] === uid &&
      prev.queryKey[3] === teamId
        ? previousData
        : undefined,
  })

  if (isLoading) {
    return (
      <div className='flex items-center gap-2'>
        <Skeleton className='h-7 w-[150px] rounded-md' />
        <Skeleton className='h-7 w-[100px] rounded-md' />
        <Skeleton className='h-7 w-[120px] rounded-md' />
      </div>
    )
  }

  if (isError) {
    return (
      <Alert
        variant='destructive'
        className='flex flex-wrap items-center gap-2'
      >
        <AlertDescription className='flex flex-wrap items-center gap-2'>
          {t('Failed to load')}
          <Button
            variant='outline'
            size='xs'
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            {t('Retry')}
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className='flex flex-wrap items-center gap-2'>
      <StatBadge
        label={t('Usage')}
        value={sensitiveVisible ? formatLogQuota(stats?.quota || 0) : '••••'}
        accent='bg-tone-blue'
      />
      <StatBadge
        label={t('RPM')}
        value={stats?.rpm || 0}
        accent='bg-tone-green'
      />
      <StatBadge
        label={t('TPM')}
        value={stats?.tpm || 0}
        accent='bg-tone-violet'
      />
    </div>
  )
}
