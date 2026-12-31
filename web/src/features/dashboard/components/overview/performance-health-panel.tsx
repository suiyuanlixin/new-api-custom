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
import { Gauge, HeartPulse, Timer } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { getDashboardPerfMetricsSummary } from '@/features/performance-metrics/api'
import {
  formatLatency,
  formatThroughput,
  formatUptimePct,
  getSuccessRateDotClass,
  getSuccessRateTextClass,
} from '@/features/performance-metrics/lib/format'
import {
  getServerErrorMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'
import { cn } from '@/lib/utils'

const PERFORMANCE_WINDOW_HOURS = 24
const TOP_MODEL_LIMIT = 6

export function PerformanceHealthPanel() {
  const { t } = useTranslation()
  const metricsQuery = useQuery({
    queryKey: ['dashboard-perf-metrics-summary', PERFORMANCE_WINDOW_HOURS],
    queryFn: async () =>
      requireServerSuccess(
        await getDashboardPerfMetricsSummary(PERFORMANCE_WINDOW_HOURS)
      ),
    staleTime: 60 * 1000,
    retry: false,
  })

  const models = useMemo(
    () => metricsQuery.data?.data.models ?? [],
    [metricsQuery.data]
  )

  const summary = metricsQuery.data?.data.summary

  const topModels = useMemo(() => models.slice(0, TOP_MODEL_LIMIT), [models])
  const loading = metricsQuery.isLoading
  const hasData = models.length > 0

  return (
    <section className='bg-card rounded-panel shadow-panel @container/health h-full overflow-hidden'>
      <div className='flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pt-4 sm:px-5'>
        <IconBadge tone='success' size='sm'>
          <HeartPulse />
        </IconBadge>
        <h3 className='text-sm font-semibold'>{t('Performance health')}</h3>
        <span className='text-muted-foreground ms-auto text-xs wrap-anywhere'>
          {t('Performance metrics for the last 24 hours')}
        </span>
      </div>

      <div className='space-y-3 p-3 sm:p-4'>
        {metricsQuery.isError ? (
          <ErrorState
            title={t('Failed to load')}
            description={getServerErrorMessage(metricsQuery.error)}
            onRetry={() => void metricsQuery.refetch()}
            retrying={metricsQuery.isFetching}
          />
        ) : (
          <>
            <div className='grid grid-cols-3 gap-2 @max-[19rem]/health:grid-cols-1'>
              <MetricCell
                icon={HeartPulse}
                label={t('Success rate')}
                value={formatUptimePct(summary?.success_rate ?? Number.NaN)}
                loading={loading}
                valueClassName={getSuccessRateTextClass(
                  summary?.success_rate ?? Number.NaN
                )}
                tone='success'
              />
              <MetricCell
                icon={Timer}
                label={t('Average latency')}
                value={formatLatency(summary?.avg_latency_ms ?? 0)}
                loading={loading}
                tone='warning'
              />
              <MetricCell
                icon={Gauge}
                label={t('Throughput')}
                value={formatThroughput(summary?.avg_tps ?? 0)}
                loading={loading}
                tone='info'
              />
            </div>

            {loading ? (
              <div className='space-y-1'>
                {['success', 'latency', 'throughput'].map((key) => (
                  <Skeleton key={key} className='h-5 w-full rounded' />
                ))}
              </div>
            ) : (
              hasData && (
                <div>
                  <span className='text-muted-foreground mb-1 block text-xs font-medium'>
                    {t('Top models by traffic')}
                  </span>
                  <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                    {topModels.map((model) => (
                      <div
                        key={model.model_name}
                        className='rounded-control bg-muted flex items-center justify-between gap-2 px-3 py-2.5'
                      >
                        <span className='min-w-0 flex-1 truncate text-xs'>
                          {model.model_name}
                        </span>
                        <span className='inline-flex shrink-0 items-center gap-1'>
                          <span
                            className={cn(
                              'size-1.5 rounded-full',
                              getSuccessRateDotClass(model.success_rate)
                            )}
                            aria-hidden='true'
                          />
                          <span
                            className={cn(
                              'tabular-nums text-xs font-semibold',
                              getSuccessRateTextClass(model.success_rate)
                            )}
                          >
                            {formatUptimePct(model.success_rate)}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}
          </>
        )}
      </div>
    </section>
  )
}

function MetricCell(props: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string
  loading: boolean
  valueClassName?: string
  tone: IconBadgeTone
}) {
  const Icon = props.icon
  return (
    <div className='bg-muted rounded-tile flex min-w-0 flex-col justify-between gap-2 p-3 @max-[19rem]/health:flex-row @max-[19rem]/health:items-center'>
      <div className='text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs font-medium @min-[19rem]/health:@max-[27rem]/health:flex-col @min-[19rem]/health:@max-[27rem]/health:items-start'>
        <IconBadge tone={props.tone} size='xs'>
          <Icon />
        </IconBadge>
        <span className='wrap-anywhere'>{props.label}</span>
      </div>
      {props.loading ? (
        <Skeleton className='h-5 w-16 max-w-full' />
      ) : (
        <div
          className={cn(
            'text-sm font-semibold wrap-anywhere tabular-nums sm:text-base',
            props.valueClassName
          )}
        >
          {props.value}
        </div>
      )}
    </div>
  )
}
