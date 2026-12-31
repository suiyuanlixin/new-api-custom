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
import { VChart } from '@visactor/react-vchart'
import { AreaChart, BarChart3, WalletCards } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Combobox } from '@/components/ui/combobox'
import { IconBadge } from '@/components/ui/icon-badge'
import {
  CONSUMPTION_DISTRIBUTION_CHART_OPTIONS,
  DEFAULT_TIME_GRANULARITY,
} from '@/features/dashboard/constants'
import { useDashboardChartTheme } from '@/features/dashboard/hooks/use-dashboard-chart-theme'
import { processChartData } from '@/features/dashboard/lib'
import type {
  ConsumptionDistributionChartType,
  QuotaDataItem,
} from '@/features/dashboard/types'
import { useMediaQuery } from '@/hooks/use-media-query'
import { toIntlLocale } from '@/i18n/languages'
import type { TimeGranularity } from '@/lib/time'
import { MAX_STACK_SEGMENTS, VCHART_OPTION } from '@/lib/vchart'

import { PanelWrapper } from '../ui/panel-wrapper'
import { ChartTypeSelector } from './chart-type-selector'

interface ConsumptionDistributionChartProps {
  data: QuotaDataItem[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  startTimestamp?: number
  timeGranularity?: TimeGranularity
  defaultChartType?: ConsumptionDistributionChartType
}

const CHART_TYPE_ICONS: Record<
  ConsumptionDistributionChartType,
  typeof BarChart3
> = {
  bar: BarChart3,
  area: AreaChart,
}

export function ConsumptionDistributionChart(
  props: ConsumptionDistributionChartProps
) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const { themeKey, chartTheme, themeReady, palette, chartRadius, textColor } =
    useDashboardChartTheme('models')
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [chartType, setChartType] = useState<ConsumptionDistributionChartType>(
    props.defaultChartType ?? 'bar'
  )
  const timeGranularity = props.timeGranularity ?? DEFAULT_TIME_GRANULARITY
  const [selectedModel, setSelectedModel] = useState<string | null>(null)
  const barModel = chartType === 'bar' ? selectedModel || undefined : undefined

  const chartData = useMemo(
    () =>
      processChartData(props.loading ? [] : props.data, timeGranularity, t, {
        chartRadius,
        reducedMotion,
        barModel,
        palette,
        textColor,
        locale,
        startTimestamp: props.startTimestamp,
      }),
    [
      props.data,
      props.loading,
      timeGranularity,
      t,
      chartRadius,
      reducedMotion,
      barModel,
      palette,
      textColor,
      locale,
      props.startTimestamp,
    ]
  )
  const spec = chartType === 'bar' ? chartData.spec_line : chartData.spec_area
  const specType = typeof spec?.type === 'string' ? spec.type : chartType
  const chartKey = [
    chartType,
    specType,
    props.loading ? 'loading' : 'ready',
    props.data.length,
    themeKey,
    chartRadius,
    chartData.focusedModel,
  ].join('-')

  const title = t('Quota Distribution')
  return (
    <PanelWrapper
      title={
        <span className='flex flex-wrap items-center gap-2'>
          <IconBadge tone='success' size='sm'>
            <WalletCards />
          </IconBadge>
          {title}
          {!props.loading && !props.error && (
            <span className='text-muted-foreground text-xs font-normal tabular-nums'>
              {t('Total:')} {chartData.totalQuotaDisplay}
            </span>
          )}
        </span>
      }
      contentLabel={title}
      loading={props.loading || !themeReady}
      error={props.error}
      onRetry={props.onRetry}
      empty={!props.data.length}
      height='h-[300px] sm:h-96'
      contentClassName='p-2 sm:p-3'
      headerActions={
        <div className='flex max-w-full flex-wrap items-center gap-2 max-sm:grow max-sm:justify-between'>
          {chartType === 'bar' &&
            chartData.models.length > MAX_STACK_SEGMENTS && (
              <Combobox
                aria-label={t('Model')}
                options={[
                  { value: '', label: t('All models') },
                  ...chartData.models.map((name) => ({
                    value: name,
                    label: name,
                  })),
                ]}
                value={chartData.focusedModel ?? ''}
                onValueChange={setSelectedModel}
                className='h-9 w-28 max-w-full text-sm sm:w-44'
              />
            )}
          <ChartTypeSelector
            label={title}
            value={chartType}
            options={CONSUMPTION_DISTRIBUTION_CHART_OPTIONS}
            icons={CHART_TYPE_ICONS}
            onChange={setChartType}
          />
        </div>
      }
    >
      <VChart
        key={chartKey}
        spec={{
          ...spec,
          theme: chartTheme,
          background: 'transparent',
        }}
        option={VCHART_OPTION}
      />
    </PanelWrapper>
  )
}
