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
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { PublicLayout } from '@/components/layout'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

import {
  MarketShareSection,
  ModelsSection,
  PulseSection,
  RankingsHero,
} from './components'
import { useRankings } from './hooks/use-rankings'
import type { RankingPeriod } from './types'

const VALID_PERIODS = new Set<RankingPeriod>(['today', 'week', 'month', 'year'])

export function Rankings() {
  const { t } = useTranslation()
  const search = useSearch({ from: '/rankings/' })
  const navigate = useNavigate()

  const period: RankingPeriod = VALID_PERIODS.has(
    search.period as RankingPeriod
  )
    ? (search.period as RankingPeriod)
    : 'week'

  const rankingsQuery = useRankings(period, { errorToast: false })
  const snapshot = rankingsQuery.data?.data

  const handlePeriodChange = (next: RankingPeriod) => {
    navigate({
      to: '/rankings',
      search: (prev) => ({ ...prev, period: next }),
    })
  }

  return (
    <PublicLayout mainClassName='flex flex-col gap-3 pb-8 sm:pb-10 md:gap-4'>
      <RankingsHero period={period} onPeriodChange={handlePeriodChange} />

      {rankingsQuery.isLoading && <RankingsLoading />}
      {!rankingsQuery.isLoading && !snapshot && (
        <ErrorState
          className='bg-card rounded-business shadow-panel wrap-anywhere'
          title={t('Unable to load rankings')}
          onRetry={() => void rankingsQuery.refetch()}
          retrying={rankingsQuery.isFetching}
          description={
            rankingsQuery.error instanceof Error
              ? rankingsQuery.error.message
              : t('Unable to load rankings data')
          }
        />
      )}
      {!rankingsQuery.isLoading && snapshot && (
        <>
          {rankingsQuery.isError && (
            <Alert
              variant='destructive'
              className='flex flex-wrap items-center justify-between gap-2'
            >
              <AlertDescription className='min-w-0 flex-auto basis-52 wrap-anywhere'>
                {t(
                  'Refresh failed. Showing the last successfully fetched data.'
                )}
              </AlertDescription>
              <Button
                variant='outline'
                disabled={rankingsQuery.isFetching}
                aria-busy={rankingsQuery.isFetching}
                onClick={() => void rankingsQuery.refetch()}
              >
                {rankingsQuery.isFetching ? t('Refreshing...') : t('Retry')}
              </Button>
            </Alert>
          )}
          <ModelsSection
            history={snapshot.models_history}
            rows={snapshot.models}
            period={period}
          />

          <MarketShareSection
            history={snapshot.vendor_share_history}
            rows={snapshot.vendors}
            period={period}
          />

          <PulseSection
            movers={snapshot.top_movers}
            droppers={snapshot.top_droppers}
          />
        </>
      )}
    </PublicLayout>
  )
}

function RankingsLoading() {
  return (
    <div className='flex flex-col gap-3 md:gap-4' aria-busy='true'>
      <Skeleton className='bg-card rounded-business h-80 w-full md:h-96' />
      <Skeleton className='bg-card rounded-business h-80 w-full md:h-96' />
      <Skeleton className='bg-card rounded-business h-80 w-full md:h-96' />
      <Skeleton className='bg-card rounded-business h-56 w-full' />
      <Skeleton className='bg-card rounded-business h-40 w-full' />
    </div>
  )
}
