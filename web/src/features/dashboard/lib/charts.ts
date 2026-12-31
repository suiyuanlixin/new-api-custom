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
import { MAX_CHART_TREND_POINTS } from '@/features/dashboard/constants'
import type {
  ChartRank,
  QuotaDataItem,
  ProcessedChartData,
  ProcessedUserChartData,
} from '@/features/dashboard/types'
import { CHART_COLORS } from '@/lib/colors'
import { formatQuotaWithCurrency, getCurrencyDisplay } from '@/lib/currency'
import dayjs from '@/lib/dayjs'
import { formatNumber } from '@/lib/format'
import { formatChartTime, type TimeGranularity } from '@/lib/time'
import {
  chartTooltipStyle,
  MAX_STACK_SEGMENTS,
  stackedBarStyle,
} from '@/lib/vchart'

type QuotaBar = {
  Time: string
  Model: string
  rawQuota: number
  members?: { key: string; value: number }[]
}

type TooltipLineItem = {
  key: string
  value: string | number
  datum?: Record<string, unknown> & Pick<QuotaBar, 'members'>
  hasShape?: boolean
}

interface ChartOptions {
  palette?: readonly string[]
  chartRadius?: number
  reducedMotion?: boolean
  barModel?: string
  startTimestamp?: number
  locale?: Intl.LocalesArgument
  textColor?: string
}

type Metric = { count: number; quota: number }
type ChartSeries = { label: string; value: number; aggregate?: boolean }

export function formatChartQuota(
  value: number,
  locale?: Intl.LocalesArgument,
  digits = 4
) {
  const { config, meta } = getCurrencyDisplay()
  if (meta.kind === 'tokens') return formatNumber(value, locale)
  const amount = Math.abs((value / config.quotaPerUnit) * meta.exchangeRate)
  const precision =
    amount > 0 && amount < 10 ** -digits
      ? Math.min(12, Math.ceil(-Math.log10(amount)))
      : digits
  return formatQuotaWithCurrency(value, {
    digitsLarge: precision,
    digitsSmall: precision,
    abbreviate: false,
    locale,
  })
}

// Bucket by actual instants. A display label can repeat across years and during
// daylight-saving transitions. Weeks start on the first selected calendar day.
function usageBuckets(
  data: QuotaDataItem[],
  granularity: TimeGranularity,
  groupBy: 'model_name' | 'username',
  startTimestamp?: number
) {
  const buckets = new Map<number, Map<string, Metric>>()
  const totals = new Map<string, Metric>()
  const first =
    startTimestamp ??
    data.reduce((min, row) => Math.min(min, row.created_at), Infinity)
  const anchor = dayjs.unix(first).startOf('day')
  for (const item of data) {
    const ts = Number(item.created_at)
    if (!Number.isFinite(ts)) continue
    let time = Math.floor(ts / 3600) * 3600
    if (granularity !== 'hour') {
      const day = dayjs.unix(ts).startOf('day')
      time = day.unix()
      if (granularity === 'week') {
        const week = Math.floor(day.diff(anchor, 'day') / 7)
        time = anchor.add(week * 7, 'day').unix()
      }
    }
    const label = item[groupBy] || 'Unknown'
    const bucket = buckets.get(time) ?? new Map<string, Metric>()
    buckets.set(time, bucket)
    for (const map of [totals, bucket]) {
      const part = map.get(label) ?? { quota: 0, count: 0 }
      part.quota += Number(item.quota) || 0
      part.count += Number(item.count) || 0
      map.set(label, part)
    }
  }

  // Preserve the legacy minimum for standalone model charts without ever
  // replacing sparse observations or adding data outside an explicit range.
  if (
    groupBy === 'model_name' &&
    startTimestamp == null &&
    buckets.size > 0 &&
    buckets.size < MAX_CHART_TREND_POINTS
  ) {
    const last = dayjs.unix(Math.max(...buckets.keys()))
    for (let i = 1; i < MAX_CHART_TREND_POINTS; i++) {
      const time = last.subtract(i, granularity).unix()
      if (!buckets.has(time)) buckets.set(time, new Map())
    }
  }

  const observed = [...buckets.keys()].sort((a, b) => a - b)
  // Fill ordinary gaps, bounding the zeroes for a very long custom range.
  // Every observed point is kept even if the time span exceeds this limit.
  const times: number[] = []
  const firstTime = dayjs.unix(observed[0])
  const lastTime = dayjs.unix(observed.at(-1) ?? 0)
  if (observed.length && lastTime.diff(firstTime, granularity) <= 1000) {
    for (
      let cursor = firstTime;
      cursor.unix() <= lastTime.unix();
      cursor = cursor.add(1, granularity)
    ) {
      times.push(cursor.unix())
    }
  } else {
    times.push(...observed)
  }
  const labels = times.map((ts) => formatChartTime(ts, granularity))
  const showYear = new Set(labels).size !== labels.length
  const timeline = times.map((ts, i) => {
    let Time = labels[i]
    if (showYear) {
      const date = dayjs.unix(ts)
      Time = date.format('YYYY-') + Time
      if (granularity === 'hour') Time = `${Time} ${date.format('Z')}`
    }
    return { Time, values: buckets.get(ts) ?? new Map<string, Metric>() }
  })
  return { timeline, totals }
}

function rankedSeries(
  totals: Map<string, Metric>,
  metric: keyof Metric,
  limit: number,
  otherLabel?: string
): ChartSeries[] {
  const sorted = [...totals]
    .map(([label, entry]) => ({ label, value: entry[metric] }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
  if (sorted.length <= limit) return sorted
  const ranked: ChartSeries[] = sorted.slice(0, limit)
  if (otherLabel) {
    ranked.push({
      label: otherLabel,
      value: sorted.slice(limit).reduce((sum, row) => sum + row.value, 0),
      aggregate: true,
    })
  }
  return ranked
}

function legendStyle(options: ChartOptions) {
  return {
    visible: true,
    orient: 'bottom',
    selectMode: 'single',
    item: {
      shape: { style: { symbolType: 'circle', size: 9 } },
      label: { style: { fontSize: 12, fill: options.textColor } },
    },
  }
}

function chartAxes(options: ChartOptions, format: (value: number) => string) {
  const baseline = {
    domainLine: { visible: false },
    tick: { visible: false },
    grid: { visible: false },
  }
  const style = { fontSize: 12, fill: options.textColor }
  return [
    {
      ...baseline,
      orient: 'bottom',
      type: 'band',
      label: { style, autoHide: true },
    },
    {
      ...baseline,
      orient: 'left',
      type: 'linear',
      label: {
        style,
        formatMethod: (value: number | string) => format(Number(value)),
      },
    },
  ]
}

function trendStyle(bucketCount: number) {
  return {
    stack: false,
    area: { style: { fillOpacity: 0.1, curveType: 'monotone' } },
    line: {
      style: {
        lineWidth: 2,
        lineCap: 'round',
        lineJoin: 'round',
        curveType: 'monotone',
      },
    },
    point: { visible: bucketCount === 1, style: { size: 6 } },
  }
}

function seriesTooltip(
  seriesField: 'User' | 'Model',
  metric: 'rawQuota' | 'Count',
  format: (value: number) => string,
  totalLabel: string,
  options: ChartOptions,
  aggregateLabel?: string
) {
  const key = (datum: Record<string, unknown>) => datum[seriesField]
  const value = (datum: Record<string, unknown>) => Number(datum[metric]) || 0
  return {
    style: {
      ...chartTooltipStyle(options.chartRadius),
      maxContentHeight: '85%',
    },
    enterable: true,
    mark: {
      shapeType: 'circle',
      content: [
        {
          key,
          value: (datum: Record<string, unknown>) => format(value(datum)),
        },
      ],
    },
    dimension: {
      shapeType: 'circle',
      content: [{ key, value }],
      updateContent: (items: TooltipLineItem[]) => {
        const entries = items.map((item) => ({
          ...item,
          value: Number(item.datum?.[metric] ?? item.value) || 0,
        }))
        const total = entries.reduce((sum, item) => sum + item.value, 0)
        entries.sort(
          (a, b) =>
            Number(a.key === aggregateLabel) -
              Number(b.key === aggregateLabel) || b.value - a.value
        )
        // The colored row matches the plotted segment. Its breakdown is
        // informational and must not be added to the column total again.
        const rows: TooltipLineItem[] = []
        for (const item of entries) {
          rows.push({ ...item, value: format(item.value) })
          for (const member of item.datum?.members ?? []) {
            rows.push({
              key: `↳ ${member.key}`,
              value: format(member.value),
              hasShape: false,
            })
          }
        }
        return [{ key: totalLabel, value: format(total) }, ...rows]
      },
    },
  }
}

export function processChartData(
  data: QuotaDataItem[],
  timeGranularity: TimeGranularity = 'day',
  t: (key: string) => string = (key) => key,
  options: ChartOptions = {}
): ProcessedChartData {
  const { timeline, totals } = usageBuckets(
    data,
    timeGranularity,
    'model_name',
    options.startTimestamp
  )
  const models = [...totals.keys()].sort()
  const other = t('Other')
  let otherLabel = other
  while (totals.has(otherLabel)) otherLabel += ' (\u2026)'
  const quotas = rankedSeries(totals, 'quota', 15, otherLabel)
  const grouped = models.length > MAX_STACK_SEGMENTS
  const leaders = grouped
    ? quotas.slice(0, MAX_STACK_SEGMENTS - 1).map((row) => row.label)
    : models
  const rest = grouped ? models.filter((name) => !leaders.includes(name)) : []
  const selected =
    grouped && options.barModel ? totals.get(options.barModel) : undefined
  const focused = selected ? options.barModel : undefined
  const barModels = focused ? [focused] : leaders
  const domain = [...leaders, otherLabel, ...rest]
  const palette = options.palette?.length ? options.palette : CHART_COLORS
  const modelColor = { type: 'ordinal', domain, range: palette }
  const colors = new Map(
    domain.map((name, i) => [name, palette[i % palette.length]])
  )
  const counts = rankedSeries(totals, 'count', 20, otherLabel)
  const ranking: ChartRank[] = counts.map((row) => ({
    ...row,
    color: colors.get(row.label) ?? palette[0],
  }))
  const pieValues = [...totals]
    .map(([type, item]) => ({ type, value: item.count }))
    .sort((a, b) => b.value - a.value)
  const totalCount = counts.reduce((sum, item) => sum + item.value, 0)
  const totalQuota = quotas.reduce((sum, item) => sum + item.value, 0)
  const formatCount = (value: number) => formatNumber(value, options.locale)
  const formatQuota = (value: number) => formatChartQuota(value, options.locale)
  const barValues: QuotaBar[] = []
  const areaValues: QuotaBar[] = []
  const trendValues: Array<{ Time: string; Model: string; Count: number }> = []
  const topQuota = new Set(quotas.map((row) => row.label))
  const topCount = new Set(counts.map((row) => row.label))
  for (const { Time, values } of timeline) {
    for (const Model of barModels) {
      barValues.push({ Time, Model, rawQuota: values.get(Model)?.quota ?? 0 })
    }
    if (grouped && !focused) {
      const members = rest
        .filter((key) => values.has(key))
        .map((key) => ({ key, value: values.get(key)?.quota ?? 0 }))
        .sort((a, b) => b.value - a.value)
      barValues.push({
        Time,
        Model: otherLabel,
        rawQuota: members.reduce((sum, member) => sum + member.value, 0),
        members,
      })
    }
    let remainingQuota = 0
    let remainingCount = 0
    for (const Model of models) {
      const entry = values.get(Model)
      const rawQuota = entry?.quota ?? 0
      const Count = entry?.count ?? 0
      if (topQuota.has(Model)) areaValues.push({ Time, Model, rawQuota })
      else remainingQuota += rawQuota
      if (topCount.has(Model)) trendValues.push({ Time, Model, Count })
      else remainingCount += Count
    }
    if (topQuota.has(otherLabel)) {
      areaValues.push({ Time, Model: otherLabel, rawQuota: remainingQuota })
    }
    if (topCount.has(otherLabel)) {
      trendValues.push({ Time, Model: otherLabel, Count: remainingCount })
    }
  }

  const base = {
    xField: 'Time',
    seriesField: 'Model',
    legends: legendStyle(options),
    color: modelColor,
    background: { fill: 'transparent' },
  }
  const quotaAxes = chartAxes(options, formatQuota)
  const seriesTotal = t('Total:')
  return {
    ranking,
    models,
    focusedModel: focused,
    totalCountDisplay: formatCount(totalCount),
    totalQuotaDisplay: formatChartQuota(
      selected?.quota ?? totalQuota,
      options.locale,
      2
    ),
    spec_pie: {
      type: 'pie',
      data: [{ id: 'id0', values: pieValues }],
      outerRadius: 0.8,
      innerRadius: 0.5,
      padAngle: 0.6,
      valueField: 'value',
      categoryField: 'type',
      pie: {
        style: { cornerRadius: Math.min(6, options.chartRadius ?? 4) },
        state: {
          hover: { outerRadius: 0.84 },
          selected: { outerRadius: 0.84 },
        },
      },
      legends: { ...legendStyle(options), selectMode: 'multiple' },
      label: {
        visible: pieValues.length <= 8,
        style: { fill: options.textColor, fontSize: 12 },
      },
      color: modelColor,
      tooltip: {
        style: chartTooltipStyle(options.chartRadius),
        mark: {
          content: [
            {
              key: (datum: Record<string, unknown>) => datum.type,
              value: (datum: Record<string, unknown>) =>
                formatCount(Number(datum.value) || 0),
            },
          ],
        },
      },
      background: { fill: 'transparent' },
    },
    spec_line: {
      ...base,
      type: 'bar',
      data: [{ id: 'barData', values: barValues }],
      yField: 'rawQuota',
      ...stackedBarStyle(options.chartRadius, options.reducedMotion),
      // With a picker the legend must not maintain a second, invisible filter.
      legends: { ...base.legends, select: !grouped, selectMode: 'focus' },
      axes: quotaAxes,
      tooltip: {
        ...seriesTooltip(
          'Model',
          'rawQuota',
          formatQuota,
          seriesTotal,
          options,
          otherLabel
        ),
        activeType: 'dimension',
      },
    },
    spec_area: {
      ...base,
      ...trendStyle(timeline.length),
      type: 'area',
      data: [{ id: 'areaData', values: areaValues }],
      yField: 'rawQuota',
      axes: quotaAxes,
      tooltip: seriesTooltip(
        'Model',
        'rawQuota',
        formatQuota,
        seriesTotal,
        options,
        otherLabel
      ),
    },
    spec_model_line: {
      ...base,
      ...trendStyle(timeline.length),
      type: 'area',
      data: [{ id: 'lineData', values: trendValues }],
      yField: 'Count',
      axes: chartAxes(options, formatCount),
      tooltip: seriesTooltip(
        'Model',
        'Count',
        formatCount,
        seriesTotal,
        options,
        otherLabel
      ),
    },
  }
}

export function processUserChartData(
  data: QuotaDataItem[],
  timeGranularity: TimeGranularity = 'day',
  t: (key: string) => string = (key) => key,
  limit = 10,
  options: ChartOptions = {}
): ProcessedUserChartData {
  const { timeline, totals } = usageBuckets(
    data,
    timeGranularity,
    'username',
    options.startTimestamp
  )
  const palette = options.palette?.length ? options.palette : CHART_COLORS
  const ranking = rankedSeries(totals, 'quota', limit).map((row, i) => ({
    ...row,
    color: palette[i % palette.length],
  }))
  const subtotal = ranking.reduce((sum, row) => sum + row.value, 0)
  const userColorMap = Object.fromEntries(
    ranking.map((row) => [row.label, row.color])
  )
  const trendValues = timeline.flatMap(({ Time, values }) =>
    ranking.map(({ label: User }) => ({
      Time,
      User,
      rawQuota: values.get(User)?.quota ?? 0,
    }))
  )
  const formatQuota = (value: number) => formatChartQuota(value, options.locale)
  return {
    ranking,
    subtotal,
    spec_user_trend: {
      ...trendStyle(timeline.length),
      type: 'area',
      data: [{ id: 'userTrendData', values: trendValues }],
      xField: 'Time',
      yField: 'rawQuota',
      seriesField: 'User',
      legends: legendStyle(options),
      axes: chartAxes(options, formatQuota),
      tooltip: seriesTooltip(
        'User',
        'rawQuota',
        formatQuota,
        t('Total:'),
        options
      ),
      color: { specified: userColorMap },
      background: { fill: 'transparent' },
    },
  }
}
