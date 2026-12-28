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
import { PieChart as PieChartIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'
import {
  DEFAULT_TIME_GRANULARITY,
  MODEL_ANALYTICS_CHART_OPTIONS,
} from '@/features/dashboard/constants'
import { useDashboardChartTheme } from '@/features/dashboard/hooks/use-dashboard-chart-theme'
import { processChartData } from '@/features/dashboard/lib'
import type {
  ModelAnalyticsChartTab,
  QuotaDataItem,
} from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import type { TimeGranularity } from '@/lib/time'
import { VCHART_OPTION } from '@/lib/vchart'

import { PanelWrapper } from '../ui/panel-wrapper'
import { RankingRows } from '../ui/ranking-rows'
import { ChartTypeSelector } from './chart-type-selector'

interface ModelChartsProps {
  data: QuotaDataItem[]
  loading?: boolean
  error?: boolean
  onRetry?: () => void
  startTimestamp?: number
  timeGranularity?: TimeGranularity
  defaultChartTab?: ModelAnalyticsChartTab
}

export function ModelCharts(props: ModelChartsProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const { resolvedTheme, themeReady, palette, chartRadius, textColor } =
    useDashboardChartTheme()
  const [activeTab, setActiveTab] = useState<ModelAnalyticsChartTab>(
    props.defaultChartTab ?? 'trend'
  )
  const timeGranularity = props.timeGranularity ?? DEFAULT_TIME_GRANULARITY

  useEffect(() => {
    if (props.defaultChartTab) setActiveTab(props.defaultChartTab)
  }, [props.defaultChartTab])

  const chartData = useMemo(
    () =>
      processChartData(props.loading ? [] : props.data, timeGranularity, t, {
        chartRadius,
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
      palette,
      textColor,
      locale,
      props.startTimestamp,
    ]
  )

  const ranking = activeTab === 'top'
  const spec =
    activeTab === 'proportion' ? chartData.spec_pie : chartData.spec_model_line
  const specType = typeof spec?.type === 'string' ? spec.type : activeTab
  const chartKey = [
    activeTab,
    specType,
    props.loading ? 'loading' : 'ready',
    props.data.length,
    resolvedTheme,
    chartRadius,
  ].join('-')

  const title = t('Model Call Analytics')
  return (
    <PanelWrapper
      title={
        <span className='flex flex-wrap items-center gap-2'>
          <IconBadge tone='chart-4' size='sm'>
            <PieChartIcon />
          </IconBadge>
          {title}
          {!props.loading && !props.error && (
            <span className='text-muted-foreground text-xs font-normal tabular-nums'>
              {t('Total:')} {chartData.totalCountDisplay}
            </span>
          )}
        </span>
      }
      contentLabel={title}
      loading={props.loading || (!ranking && !themeReady)}
      error={props.error}
      onRetry={props.onRetry}
      empty={!props.data.length}
      height={ranking && props.data.length > 0 ? 'h-auto' : 'h-[300px] sm:h-96'}
      contentClassName={
        ranking ? 'px-2.5 pb-2.5 md:px-3 md:pb-3' : 'p-2 sm:p-3'
      }
      headerActions={
        <ChartTypeSelector
          label={title}
          value={activeTab}
          options={MODEL_ANALYTICS_CHART_OPTIONS}
          onChange={setActiveTab}
        />
      }
    >
      {ranking ? (
        <RankingRows
          label={t('Call Count Ranking')}
          metric='count'
          rows={chartData.ranking}
        />
      ) : (
        <VChart
          key={chartKey}
          spec={{
            ...spec,
            theme: resolvedTheme === 'dark' ? 'dark' : 'light',
            background: 'transparent',
          }}
          option={VCHART_OPTION}
        />
      )}
    </PanelWrapper>
  )
}
