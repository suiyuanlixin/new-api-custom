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
import { VChart } from '@visactor/react-vchart'
import { Users, Loader2 } from 'lucide-react'
import { useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { getUserQuotaDataByUsers } from '@/features/dashboard/api'
import {
  TIME_GRANULARITY_OPTIONS,
  TIME_RANGE_PRESETS,
} from '@/features/dashboard/constants'
import { useDashboardChartTheme } from '@/features/dashboard/hooks/use-dashboard-chart-theme'
import {
  getDefaultDays,
  saveGranularity,
  processUserChartData,
} from '@/features/dashboard/lib'
import { formatChartQuota } from '@/features/dashboard/lib/charts'
import type { UserChartsFilters } from '@/features/dashboard/types'
import { useTeamWorkspace } from '@/features/teams/workspace'
import { toIntlLocale } from '@/i18n/languages'
import { requireServerSuccess } from '@/lib/server-error-message'
import { getRollingDateRange, type TimeGranularity } from '@/lib/time'
import { VCHART_OPTION } from '@/lib/vchart'
import { useAuthStore } from '@/stores/auth-store'

import { PanelWrapper } from '../ui/panel-wrapper'
import { RankingRows } from '../ui/ranking-rows'

const TOP_USER_LIMIT_OPTIONS = [5, 10, 20, 50]

interface UserChartsProps {
  filters: UserChartsFilters
  onFiltersChange: (filters: UserChartsFilters) => void
}

export function UserCharts(props: UserChartsProps) {
  const team = useTeamWorkspace()
  const uid = useAuthStore((s) => s.auth.user?.id)
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const { resolvedTheme, themeReady, palette, chartRadius, textColor } =
    useDashboardChartTheme()

  // The selection is owned by the dashboard parent so it persists across
  // sub-section switches; the rolling window is derived from the chosen range.
  const timeGranularity = props.filters.timeGranularity
  const selectedRange = props.filters.selectedRange
  const topUserLimit = props.filters.topUserLimit
  const onFiltersChange = props.onFiltersChange

  const timeRange = useMemo(() => {
    const { start, end } = getRollingDateRange(selectedRange)
    return {
      start_timestamp: Math.floor(start.getTime() / 1000),
      end_timestamp: Math.floor(end.getTime() / 1000),
    }
  }, [selectedRange])

  const handleRangeChange = useCallback(
    (days: number) => {
      onFiltersChange({ ...props.filters, selectedRange: days })
    },
    [onFiltersChange, props.filters]
  )

  const handleGranularityChange = useCallback(
    (g: TimeGranularity) => {
      saveGranularity(g)
      onFiltersChange({
        ...props.filters,
        timeGranularity: g,
        selectedRange: getDefaultDays(g),
      })
    },
    [onFiltersChange, props.filters]
  )

  const handleTopUserLimitChange = useCallback(
    (limit: number) => {
      onFiltersChange({ ...props.filters, topUserLimit: limit })
    },
    [onFiltersChange, props.filters]
  )

  const {
    data: userData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['dashboard', 'user-quota', timeRange, uid, team?.team.id],
    queryFn: async () =>
      requireServerSuccess(
        await getUserQuotaDataByUsers(timeRange, team?.team.id)
      ),
    select: (res) => (res.success ? res.data : []),
    staleTime: 60_000,
  })

  const chartData = useMemo(
    () =>
      processUserChartData(
        isLoading ? [] : (userData ?? []),
        timeGranularity,
        t,
        topUserLimit,
        {
          palette,
          chartRadius,
          textColor,
          locale,
          startTimestamp: timeRange.start_timestamp,
        }
      ),
    [
      userData,
      isLoading,
      timeGranularity,
      t,
      topUserLimit,
      palette,
      chartRadius,
      textColor,
      locale,
      timeRange.start_timestamp,
    ]
  )

  const common = {
    empty: !userData?.length,
    error: isError,
    onRetry: () => void refetch(),
  }
  const rankTitle = t('User Consumption Ranking')
  const trendTitle = t('User Consumption Trend')
  const subtotal =
    !isLoading && !isError && chartData.ranking.length > 0 ? (
      <span className='text-muted-foreground text-xs font-normal tabular-nums'>
        {t('Top {{count}} subtotal', { count: chartData.ranking.length })}{' '}
        {formatChartQuota(chartData.subtotal, locale, 2)}
      </span>
    ) : null

  return (
    <div className='flex flex-col gap-3 md:gap-4'>
      <div className='bg-card rounded-panel shadow-panel flex flex-wrap items-center gap-3 p-3 md:gap-4 md:p-4'>
        <Tabs
          value={String(selectedRange)}
          onValueChange={(value) => handleRangeChange(Number(value))}
          className='max-w-full shrink-0 overflow-x-auto'
        >
          <TabsList>
            {TIME_RANGE_PRESETS.map((preset) => (
              <TabsTrigger
                key={preset.days}
                value={String(preset.days)}
                className='px-2.5 text-xs'
              >
                {t(preset.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Tabs
          value={timeGranularity}
          onValueChange={(value) =>
            handleGranularityChange(value as TimeGranularity)
          }
          className='max-w-full shrink-0 overflow-x-auto'
        >
          <TabsList>
            {TIME_GRANULARITY_OPTIONS.map((opt) => (
              <TabsTrigger
                key={opt.value}
                value={opt.value}
                className='px-2.5 text-xs'
              >
                {t(opt.label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <Tabs
          value={String(topUserLimit)}
          onValueChange={(value) => handleTopUserLimitChange(Number(value))}
          className='max-w-full shrink-0 overflow-x-auto'
        >
          <TabsList>
            <span className='text-muted-foreground px-2 text-xs font-medium whitespace-nowrap'>
              {t('Top Users')}
            </span>
            {TOP_USER_LIMIT_OPTIONS.map((limit) => (
              <TabsTrigger
                key={limit}
                value={String(limit)}
                className='px-2.5 text-xs'
              >
                {t('Top {{count}}', { count: limit })}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {isLoading && (
          <Loader2 className='text-muted-foreground size-4 animate-spin' />
        )}
      </div>

      <PanelWrapper
        {...common}
        title={
          <span className='flex flex-wrap items-center gap-2'>
            <IconBadge tone='info' size='sm'>
              <Users />
            </IconBadge>
            {rankTitle}
            {subtotal}
          </span>
        }
        contentLabel={rankTitle}
        loading={isLoading}
        height={userData?.length ? 'h-auto' : 'h-[300px] sm:h-96'}
        contentClassName='px-2.5 pb-2.5 md:px-3 md:pb-3'
      >
        <RankingRows
          rows={chartData.ranking}
          label={rankTitle}
          metric='quota'
        />
      </PanelWrapper>
      <PanelWrapper
        {...common}
        title={
          <span className='flex flex-wrap items-center gap-2'>
            <IconBadge tone='info' size='sm'>
              <Users />
            </IconBadge>
            {trendTitle}
            {subtotal}
          </span>
        }
        contentLabel={trendTitle}
        loading={isLoading || !themeReady}
        height='h-[300px] sm:h-96'
        contentClassName='p-2 sm:p-3'
      >
        <VChart
          key={['user-trend', topUserLimit, resolvedTheme, chartRadius].join(
            '-'
          )}
          spec={{
            ...chartData.spec_user_trend,
            theme: resolvedTheme,
            background: 'transparent',
          }}
          option={VCHART_OPTION}
        />
      </PanelWrapper>
    </div>
  )
}
