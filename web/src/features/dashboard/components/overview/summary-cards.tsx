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
import {
  ArrowRight,
  Flame,
  ShieldCheck,
  TrendingDown,
  WalletCards,
} from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { StaggerContainer, StaggerItem } from '@/components/page-transition'
import { Button } from '@/components/ui/button'
import { getUserQuotaDates } from '@/features/dashboard/api'
import { useSummaryCardsConfig } from '@/features/dashboard/hooks/use-dashboard-config'
import { useTeamWorkspace } from '@/features/teams/workspace'
import { WorkspaceLink as Link } from '@/features/teams/workspace-link'
import { useStatus } from '@/hooks/use-status'
import { getCurrencyLabel, isCurrencyDisplayEnabled } from '@/lib/currency'
import dayjs from '@/lib/dayjs'
import { formatNumber, formatQuota } from '@/lib/format'
import { requireServerSuccess } from '@/lib/server-error-message'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { StatCard } from '../ui/stat-card'
import { getOverviewTrends } from './summary-trends'

function getRunwayDays(
  remainQuota: number,
  recentUsage: number
): number | null {
  if (remainQuota <= 0 || recentUsage <= 0) return null
  const days = remainQuota / recentUsage
  if (!Number.isFinite(days)) return null
  return days
}

type HealthLevel = 'healthy' | 'caution' | 'critical'

function getHealthLevel(remainQuota: number, recentUsage: number): HealthLevel {
  if (remainQuota <= 0) return 'critical'
  const days = getRunwayDays(remainQuota, recentUsage)
  if (days !== null && days < 3) return 'caution'
  return 'healthy'
}

const HEALTH_CONFIG: Record<
  HealthLevel,
  { dotClass: string; labelKey: string }
> = {
  healthy: {
    dotClass: 'bg-success',
    labelKey: 'Healthy',
  },
  caution: {
    dotClass: 'bg-warning',
    labelKey: 'Low balance',
  },
  critical: {
    dotClass: 'bg-destructive',
    labelKey: 'Balance depleted',
  },
}

export function SummaryCards() {
  const { t } = useTranslation()
  const team = useTeamWorkspace()
  const user = useAuthStore((state) => state.auth.user)
  const { status, loading } = useStatus()

  const days = Math.min(7, Math.max(1, status?.log_max_range_days || 7))
  const summaryTimeRange = useMemo(() => {
    const now = dayjs()
    const firstHour = (Math.floor(now.unix() / 3600) - 23) * 3600
    const firstDate = now
      .startOf('day')
      .subtract(days - 1, 'day')
      .unix()
    return {
      start_timestamp: Math.min(firstHour, firstDate),
      end_timestamp: now.unix(),
    }
  }, [days])
  const remainQuota = Number(team ? team.team.balance : (user?.quota ?? 0))
  const usedQuota = Number(team ? team.used_quota : (user?.used_quota ?? 0))
  const requestCount = Number(
    team ? team.request_count : (user?.request_count ?? 0)
  )

  const usageTrendQuery = useQuery({
    queryKey: [
      'dashboard',
      'overview',
      'summary-sparklines',
      user?.id,
      team?.team.id,
      summaryTimeRange.start_timestamp,
      summaryTimeRange.end_timestamp,
    ],
    enabled: !loading && Boolean(user?.id),
    queryFn: async () =>
      requireServerSuccess(
        await getUserQuotaDates(
          {
            start_timestamp: summaryTimeRange.start_timestamp,
            end_timestamp: summaryTimeRange.end_timestamp,
            default_time: 'hour',
          },
          false,
          team?.team.id
        )
      ),
    staleTime: 60 * 1000,
  })

  const summaryValues = useMemo(() => {
    return {
      usedDisplay: formatQuota(usedQuota),
      requestCountDisplay: formatNumber(requestCount),
    }
  }, [requestCount, usedQuota])

  const currencyEnabledFromStore = isCurrencyDisplayEnabled()
  const statusCurrencyFlag =
    typeof status?.display_in_currency === 'boolean'
      ? Boolean(status.display_in_currency)
      : undefined
  const currencyEnabled =
    statusCurrencyFlag !== undefined
      ? statusCurrencyFlag
      : currencyEnabledFromStore
  const currencyLabel = currencyEnabled ? getCurrencyLabel() : 'Tokens'

  const sparklineData = useMemo(
    () =>
      getOverviewTrends(
        usageTrendQuery.data?.data ?? [],
        summaryTimeRange.end_timestamp,
        days
      ),
    [usageTrendQuery.data?.data, summaryTimeRange.end_timestamp, days]
  )
  const recentUsage = sparklineData.hourly.reduce(
    (total, value) => total + value,
    0
  )
  const usageReady = usageTrendQuery.isSuccess
  const trendLabel =
    days === 7 ? t('Last 7 days') : t('Days shown: {{count}}', { count: days })
  const trends: Record<string, number[]> = {
    todayUsage: sparklineData.hourly,
    usage: sparklineData.usage,
    requests: sparklineData.requests,
  }

  const healthLevel = getHealthLevel(remainQuota, recentUsage)
  const healthCfg = HEALTH_CONFIG[healthLevel]
  const runwayDays = getRunwayDays(remainQuota, recentUsage)

  const todayUsageDisplay = usageReady ? formatQuota(recentUsage) : '—'
  let runwayDisplay: string
  if (!usageReady) {
    runwayDisplay = '—'
  } else if (runwayDays !== null) {
    if (runwayDays < 1) {
      runwayDisplay = t('Less than 1 day left')
    } else if (runwayDays > 999) {
      runwayDisplay = `999+ ${t('days')}`
    } else {
      runwayDisplay = `~${formatNumber(Math.floor(runwayDays))} ${t('days')}`
    }
  } else if (remainQuota <= 0) {
    runwayDisplay = t('Balance depleted')
  } else {
    runwayDisplay = t('No recent usage')
  }

  const items = useSummaryCardsConfig({
    ...summaryValues,
    todayUsageDisplay,
    currencyEnabled,
    currencyLabel,
  }).map((config, index) => {
    const tones = ['accent-1', 'accent-2', 'accent-3'] as const

    return {
      key: config.key,
      title: config.title,
      value: config.value,
      desc: config.description,
      icon: config.icon,
      tone: tones[index] ?? 'accent-3',
      sparkline: usageReady ? trends[config.key] : undefined,
      trendLabel: config.key === 'todayUsage' ? t('Hourly trend') : trendLabel,
      sparklineVariant: 'line' as const,
    }
  })

  return (
    <div className='bg-card rounded-panel shadow-panel flex min-w-0 flex-col gap-3 overflow-hidden p-2.5 md:gap-4 md:p-3'>
      <div className='flex flex-wrap items-center justify-between gap-2 px-1.5 pt-1.5 md:px-2 md:pt-2'>
        <div className='flex min-w-0 flex-1 flex-col gap-1'>
          <h3 className='text-sm font-semibold sm:text-base'>
            {t('Usage at a glance')}
          </h3>
          <p className='text-muted-foreground text-xs sm:text-sm'>
            {t('Monitor balance, usage, and request volume')}
          </p>
        </div>
        <div className='flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3'>
          {usageTrendQuery.isError && (
            <span role='status' className='text-destructive text-xs'>
              {t('Failed to load')}
            </span>
          )}
          {usageReady && (
            <span className='flex items-center gap-1.5'>
              <span
                className={cn('size-1.5 rounded-full', healthCfg.dotClass)}
                aria-hidden='true'
              />
              <span className='text-muted-foreground text-[11px] font-medium'>
                {t(healthCfg.labelKey)}
              </span>
            </span>
          )}
          <Button className='h-9 gap-2 px-3' render={<Link to='/wallet' />}>
            <span>{t('Wallet')}</span>
            <ArrowRight data-icon='inline-end' />
          </Button>
        </div>
      </div>
      <StaggerContainer className='grid grid-cols-2 gap-2 md:gap-3 @4xl/content:grid-cols-4'>
        {items.map((it) => (
          <StaggerItem
            key={it.key}
            className={cn(
              'rounded-tile min-w-0 p-3 @2xl/content:p-4',
              it.tone === 'accent-1' && 'bg-tone-blue',
              it.tone === 'accent-2' && 'bg-tone-sky',
              it.tone === 'accent-3' && 'bg-tone-violet'
            )}
          >
            <StatCard
              title={it.title}
              value={it.value}
              description={it.desc}
              icon={it.icon}
              tone={it.tone}
              sparkline={it.sparkline}
              sparklineVariant={it.sparklineVariant}
              loading={
                loading ||
                (it.key === 'todayUsage' && usageTrendQuery.isPending)
              }
              trendLabel={it.trendLabel}
              compactMobile
            />
          </StaggerItem>
        ))}
        <StaggerItem className='bg-muted rounded-tile flex min-w-0 flex-col gap-2 p-2 sm:gap-3'>
          <div className='min-w-0 px-1 pt-1 @2xl/content:px-2 @2xl/content:pt-2'>
            <StatCard
              title={t('Credit remaining')}
              value={formatQuota(remainQuota)}
              icon={WalletCards}
              iconTone='primary'
              compactMobile
              loading={loading}
              showVisualization={false}
            />
          </div>
          <div className='mt-auto grid grid-cols-1 gap-x-2 gap-y-1.5 sm:grid-cols-2'>
            <div className='bg-secondary rounded-inset flex min-w-0 flex-wrap items-center justify-between gap-1 px-2 py-1.5 sm:row-span-2 sm:grid sm:grid-rows-subgrid sm:py-2'>
              <div className='text-muted-foreground flex items-center gap-1 text-[11px] leading-none font-medium'>
                <Flame
                  className='size-3 shrink-0 @max-7xl/content:hidden'
                  aria-hidden='true'
                />
                <span className='text-balance wrap-anywhere'>
                  {t('Last 24h usage')}
                </span>
              </div>
              <div
                title={todayUsageDisplay}
                className='text-foreground text-xs font-semibold wrap-anywhere tabular-nums'
              >
                {todayUsageDisplay}
              </div>
            </div>
            <div className='bg-secondary rounded-inset flex min-w-0 flex-wrap items-center justify-between gap-1 px-2 py-1.5 sm:row-span-2 sm:grid sm:grid-rows-subgrid sm:py-2'>
              <div className='text-muted-foreground flex items-center gap-1 text-[11px] leading-none font-medium'>
                {usageReady &&
                  (runwayDays !== null && runwayDays < 3 ? (
                    <TrendingDown
                      className='size-3 shrink-0 @max-7xl/content:hidden'
                      aria-hidden='true'
                    />
                  ) : (
                    <ShieldCheck
                      className='size-3 shrink-0 @max-7xl/content:hidden'
                      aria-hidden='true'
                    />
                  ))}
                <span className='text-balance wrap-anywhere'>
                  {t('Runway')}
                </span>
              </div>
              <div
                className={cn(
                  'text-xs font-semibold text-balance wrap-anywhere tabular-nums',
                  healthLevel === 'critical' && 'text-destructive',
                  healthLevel === 'caution' && 'text-warning'
                )}
              >
                {runwayDisplay}
              </div>
            </div>
          </div>
        </StaggerItem>
      </StaggerContainer>
    </div>
  )
}
