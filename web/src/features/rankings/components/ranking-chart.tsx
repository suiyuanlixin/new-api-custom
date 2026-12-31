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
import { BarChart3, PieChart } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { TruncatedCell } from '@/components/data-table'
import { IconBadge } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useMediaQuery } from '@/hooks'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { useThemeColor } from '@/lib/theme-color'
import { chartTooltipStyle, stackedBarStyle, VCHART_OPTION } from '@/lib/vchart'

import type {
  RankingPoint,
  useRankingSeries,
} from '../hooks/use-ranking-series'
import { formatShare, formatTokens } from '../lib/format'

type RankingChartProps = {
  title: string
  description: string
  chart: ReturnType<typeof useRankingSeries>
  kind: 'model' | 'vendor'
}

type TooltipRow = {
  key: string
  value: string | number
  datum?: Partial<RankingPoint>
  hasShape?: boolean
}

export function RankingChart(props: RankingChartProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const {
    chartRadius,
    textColor,
    themeReady,
    themeKey,
    chartTheme,
    colors,
    series,
    points,
  } = props.chart
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const chartGridColor = useThemeColor('--border')
  const byModel = props.kind === 'model'
  const Icon = byModel ? BarChart3 : PieChart
  const metric = byModel ? 'tokens' : 'share'
  // The leaderboard is capped independently of history. Its rows cannot be
  // summed to recover the token total of the long tail.
  const total = series.reduce((sum, entry) => sum + entry.total, 0)
  const labels = useMemo(
    () => new Map(points.map((point) => [point.ts, point.label])),
    [points]
  )
  const spec = useMemo(() => {
    if (!points.length) return null
    const counts = new Map<string, number>()
    for (const label of labels.values()) {
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
    const title = {
      value: (datum: Record<string, unknown>) => {
        const label = String(datum.label ?? '')
        if ((counts.get(label) ?? 0) < 2) return label
        // Labels such as 08:00 repeat when a rolling period crosses midnight.
        // Disambiguate the two buckets without printing the raw ISO string.
        const time = Date.parse(String(datum.ts))
        if (!Number.isFinite(time)) return label
        const stamp = new Date(time)
          .toISOString()
          .slice(0, 16)
          .replace('T', ' ')
        return `${label} · ${stamp} UTC`
      },
    }
    const axis = { domainLine: { visible: false }, tick: { visible: false } }
    const label = { fill: textColor, fontSize: 12 }
    const key = (datum: Record<string, unknown>) =>
      datum.name === 'Others' ? t('Other') : String(datum.name ?? '')
    const formatValue = (value: number, tokens = 0) =>
      byModel
        ? formatTokens(value)
        : `${formatShare(value)} · ${formatTokens(tokens)}`
    return {
      type: 'bar' as const,
      data: [{ id: props.kind, values: points }],
      xField: 'ts',
      yField: metric,
      seriesField: 'name',
      color: {
        type: 'ordinal',
        domain: [...colors.keys()],
        range: [...colors.values()],
      },
      ...stackedBarStyle(chartRadius, reducedMotion),
      legends: { visible: false },
      axes: [
        {
          ...axis,
          orient: 'bottom',
          label: {
            style: label,
            autoHide: true,
            autoLimit: true,
            formatMethod: (value: string | number) =>
              labels.get(String(value)) ?? String(value),
          },
        },
        {
          ...axis,
          orient: 'left',
          min: 0,
          max: byModel ? undefined : 1,
          label: {
            formatMethod: (value: number | string) =>
              byModel
                ? formatTokens(Number(value))
                : `${Math.round(Number(value) * 100)}%`,
            style: label,
          },
          grid: {
            visible: true,
            style: { lineDash: [3, 3], stroke: chartGridColor },
          },
        },
      ],
      tooltip: {
        activeType: 'dimension' as const,
        enterable: true,
        style: { ...chartTooltipStyle(chartRadius), maxContentHeight: '85%' },
        dimension: {
          title,
          content: [
            {
              key,
              value: (datum: Record<string, unknown>) =>
                Number(datum[metric]) || 0,
            },
          ],
          updateContent: (items: TooltipRow[]) => {
            const entries = items
              .map((item) => ({
                ...item,
                value: Number(item.datum?.[metric] ?? item.value) || 0,
              }))
              .filter((item) => byModel || item.value > 0)
              .sort(
                (a, b) =>
                  Number(a.datum?.name === 'Others') -
                    Number(b.datum?.name === 'Others') || b.value - a.value
              )
            const rows: TooltipRow[] = []
            for (const item of entries) {
              rows.push({
                ...item,
                value: formatValue(item.value, item.datum?.tokens),
              })
              const members = item.datum?.members
              if (
                !members ||
                (members.length === 1 && members[0].name === 'Others')
              ) {
                continue
              }
              for (const member of members) {
                if (!byModel && member.share <= 0) continue
                const name =
                  member.name === 'Others' ? t('Remaining') : member.name
                rows.push({
                  key: `↳ ${name}`,
                  value: formatValue(member[metric], member.tokens),
                  hasShape: false,
                })
              }
            }
            if (byModel) {
              const sum = entries.reduce((acc, item) => acc + item.value, 0)
              rows.unshift({
                key: t('Total:'),
                value: formatTokens(sum),
                hasShape: false,
              })
            }
            return rows
          },
        },
      },
    }
  }, [
    byModel,
    chartGridColor,
    chartRadius,
    colors,
    labels,
    metric,
    props.kind,
    points,
    reducedMotion,
    t,
    textColor,
  ])

  return (
    <section
      aria-label={props.title}
      className='bg-card rounded-business shadow-panel flex min-w-0 flex-col gap-3 p-2.5 pt-4 md:gap-4 md:p-3 md:pt-5'
    >
      <header className='flex flex-wrap items-center justify-between gap-3 px-1.5 md:px-2'>
        <div className='flex min-w-0 flex-1 items-center gap-3'>
          <IconBadge tone='primary'>
            <Icon />
          </IconBadge>
          <div className='min-w-0'>
            <h2 className='text-base font-semibold'>{props.title}</h2>
            <p className='text-muted-foreground mt-1 text-sm text-pretty'>
              {props.description}
            </p>
          </div>
        </div>
        {byModel && (
          <div className='shrink-0 text-right'>
            <div
              className='text-primary text-xl font-semibold tabular-nums sm:text-2xl'
              title={formatNumber(total, locale)}
            >
              {formatTokens(total)}
            </div>
            <div className='text-muted-foreground text-xs font-medium uppercase'>
              {t('tokens')}
            </div>
          </div>
        )}
      </header>
      {!spec && (
        <div className='text-muted-foreground bg-muted rounded-tile flex min-h-24 items-center justify-center p-4 text-center text-sm'>
          {t('No history data available')}
        </div>
      )}
      {spec && !themeReady && (
        <Skeleton className='rounded-tile h-60 sm:h-72' />
      )}
      {spec && themeReady && (
        <div className='min-w-0 overflow-x-auto overscroll-x-contain'>
          {/* Reserve space for the y-axis and keep dense columns scrollable. */}
          <div
            className='h-60 sm:h-72'
            style={{ minWidth: 80 + labels.size * 15 }}
          >
            <VChart
              key={`${props.kind}-${themeKey}`}
              spec={{
                ...spec,
                theme: chartTheme,
                background: 'transparent',
              }}
              option={VCHART_OPTION}
            />
          </div>
        </div>
      )}
      {spec && series.length > 0 && (
        <div className='flex min-w-0 flex-wrap justify-center gap-x-2 gap-y-1'>
          {series.map((entry) => {
            const name = entry.name === 'Others' ? t('Other') : entry.name
            return (
              <TruncatedCell
                key={entry.name}
                tabIndex={0}
                className='rounded-control focus-visible:ring-ring hover:bg-muted max-w-[47%] px-2 py-1 text-xs focus-visible:ring-2 focus-visible:outline-none sm:max-w-48'
                contentClassName='flex items-center gap-1.5'
                tooltipContent={
                  <span className='wrap-anywhere'>
                    {name} · {formatNumber(entry.total, locale)} {t('tokens')}
                    {entry.share != null && ` · ${formatShare(entry.share)}`}
                  </span>
                }
              >
                <span
                  aria-hidden='true'
                  className='size-2.5 shrink-0 rounded-full'
                  style={{ backgroundColor: colors.get(entry.name) }}
                />
                <span className='truncate'>{name}</span>
              </TruncatedCell>
            )
          })}
        </div>
      )}
    </section>
  )
}
