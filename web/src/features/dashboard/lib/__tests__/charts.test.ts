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
import { describe, expect, test } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import { CHART_COLORS } from '@/lib/colors'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { formatNumber } from '@/lib/format'
import type { TimeGranularity } from '@/lib/time'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { processChartData, processUserChartData } from '../charts'

const cases: Array<{
  granularity: TimeGranularity
  start: string
  interval: number
  labels: string[]
}> = [
  {
    granularity: 'hour',
    start: '2025-12-31T20:00:00',
    interval: 3600,
    labels: [
      '12-31 20:00',
      '12-31 21:00',
      '12-31 22:00',
      '12-31 23:00',
      '01-01 00:00',
      '01-01 01:00',
      '01-01 02:00',
      '01-01 03:00',
    ],
  },
  {
    granularity: 'day',
    start: '2025-12-27T12:00:00',
    interval: 86400,
    labels: [
      '12-27',
      '12-28',
      '12-29',
      '12-30',
      '12-31',
      '01-01',
      '01-02',
      '01-03',
    ],
  },
  {
    granularity: 'week',
    start: '2025-11-29T12:00:00',
    interval: 604800,
    labels: [
      '11-29 - 12-05',
      '12-06 - 12-12',
      '12-13 - 12-19',
      '12-20 - 12-26',
      '12-27 - 01-02',
      '01-03 - 01-09',
      '01-10 - 01-16',
      '01-17 - 01-23',
    ],
  },
]

function unorderedUsage(start: string, interval: number): QuotaDataItem[] {
  const first = new Date(start).getTime() / 1000
  const rows = Array.from({ length: 8 }, (_, i) => ({
    created_at: first + i * interval,
    model_name: 'model-a',
    username: 'alice',
    quota: (i + 1) * 500000,
    count: i + 1,
  }))
  // Same hour, or a second hourly record within the same day/week label.
  const duplicate = {
    ...rows[0],
    created_at: first + (interval === 3600 ? 0 : 3600),
    quota: 5000000,
    count: 10,
  }
  return [
    rows[7],
    rows[2],
    duplicate,
    rows[5],
    rows[0],
    rows[6],
    rows[1],
    rows[4],
    rows[3],
  ]
}

test('uses a uniform segment radius even with empty and tiny outer series', () => {
  const created_at = 1700000000
  const rows = [0, 150000, 1, 0].map((quota, index) => ({
    created_at,
    model_name: `series-${index}`,
    quota,
  }))
  const { spec_line: spec } = processChartData(rows, 'day', undefined, {
    startTimestamp: created_at,
    chartRadius: 10,
  })
  expect(spec.bar.style.cornerRadius).toBe(8)
  expect(spec.legends.selectMode).toBe('focus')
  expect(spec).not.toHaveProperty('stackCornerRadius')
  expect(
    spec.data[0].values.map((row: { rawQuota: number }) => row.rawQuota)
  ).toEqual([0, 150000, 1, 0])
})

test('uses the shared chart palette when theme colors are unavailable', () => {
  const data = unorderedUsage('2025-12-27T12:00:00', 86400)
  const model = processChartData(data, 'day', undefined, { palette: [] })
  const user = processUserChartData(data, 'day')

  expect(model.spec_line.color.range).toEqual(CHART_COLORS)
  expect(user.ranking[0].color).toBe(model.spec_line.color.range[0])
})

test('uses the same series colors for model, quota and user charts', () => {
  const data = unorderedUsage('2025-12-27T12:00:00', 86400)
  const palette = ['#416b8f', '#20847f']
  const model = processChartData(data, 'day', undefined, { palette })
  const user = processUserChartData(data, 'day', undefined, 5, { palette })

  expect(model.spec_line.color.range[0]).toBe(palette[0])
  expect(model.spec_model_line.color).toEqual(model.spec_line.color)
  expect(model.spec_pie.color).toEqual(model.spec_line.color)
  expect(user.ranking[0].color).toBe(palette[0])
  expect(user.spec_user_trend.color.specified.alice).toEqual(
    user.ranking[0].color
  )
})

describe.each(cases)('dashboard $granularity chart chronology', (scenario) => {
  test('orders model buckets across New Year while aggregating repeated labels', () => {
    const data = unorderedUsage(scenario.start, scenario.interval)
    const original = structuredClone(data)
    const result = processChartData(data, scenario.granularity)

    for (const key of ['spec_line', 'spec_area', 'spec_model_line'] as const) {
      const values: Array<{ Time: string; rawQuota: number; Count: number }> =
        result[key].data[0].values
      expect(values.map((row) => row.Time)).toEqual(scenario.labels)
      expect(
        values.map((row) =>
          key === 'spec_model_line' ? row.Count : row.rawQuota / 500000
        )
      ).toEqual([11, 2, 3, 4, 5, 6, 7, 8])
    }
    expect(data).toEqual(original)
  })

  test('orders user buckets across New Year while aggregating repeated labels', () => {
    const data = unorderedUsage(scenario.start, scenario.interval)
    const original = structuredClone(data)
    const result = processUserChartData(data, scenario.granularity)
    const values: Array<{ Time: string; rawQuota: number }> =
      result.spec_user_trend.data[0].values

    expect(values.map((row) => row.Time)).toEqual(scenario.labels)
    expect(values.map((row) => row.rawQuota / 500000)).toEqual([
      11, 2, 3, 4, 5, 6, 7, 8,
    ])
    expect(data).toEqual(original)
  })

  test('keeps the existing seven padded model buckets in chronological order', () => {
    const data = [unorderedUsage(scenario.start, scenario.interval)[0]]
    const result = processChartData(data, scenario.granularity)

    for (const key of ['spec_line', 'spec_area', 'spec_model_line'] as const) {
      const values: Array<{ Time: string; rawQuota: number; Count: number }> =
        result[key].data[0].values
      expect(values.map((row) => row.Time)).toEqual(scenario.labels.slice(1))
      expect(
        values.map((row) =>
          key === 'spec_model_line' ? row.Count : row.rawQuota / 500000
        )
      ).toEqual([0, 0, 0, 0, 0, 0, 8])
    }
  })
})

test('sparse hourly observations keep both real values before and after a long gap', () => {
  const first = new Date('2026-03-01T00:00:00').getTime() / 1000
  const data = [
    { created_at: first, model_name: 'a', quota: 7, count: 2 },
    { created_at: first + 12 * 3600, model_name: 'a', quota: 1, count: 1 },
  ]
  const chart = processChartData(data, 'hour')
  for (const spec of [chart.spec_line, chart.spec_area]) {
    expect(spec.yField).toBe('rawQuota')
    expect(
      spec.data[0].values
        .filter((row: { rawQuota: number }) => row.rawQuota > 0)
        .map((row: { rawQuota: number }) => row.rawQuota)
    ).toEqual([7, 1])
  }
  expect(
    chart.spec_model_line.data[0].values
      .filter((row: { Count: number }) => row.Count > 0)
      .map((row: { Count: number }) => row.Count)
  ).toEqual([2, 1])
})

test('weekly models and user trends share nonoverlapping weeks anchored to the selected start', () => {
  const start = new Date('2026-01-01T00:00:00').getTime() / 1000
  const data = [1, 6, 7, 8].map((day, i) => ({
    created_at: start + day * 86400,
    model_name: 'a',
    username: 'a',
    quota: i + 1,
    count: 1,
  }))
  const model = processChartData(data, 'week', undefined, {
    chartRadius: 0,
    startTimestamp: start,
  })
  const users = processUserChartData(data, 'week', undefined, 10, {
    startTimestamp: start,
  })
  for (const spec of [
    model.spec_line,
    model.spec_area,
    users.spec_user_trend,
  ]) {
    expect(
      spec.data[0].values.map((row: { Time: string; rawQuota: number }) => [
        row.Time,
        row.rawQuota,
      ])
    ).toEqual([
      ['01-01 - 01-07', 3],
      ['01-08 - 01-14', 7],
    ])
  }
  expect(
    model.spec_model_line.data[0].values.map(
      (row: { Count: number }) => row.Count
    )
  ).toEqual([2, 2])
})

test('identical calendar labels from different years never merge', () => {
  const rows = [2025, 2026].map((year) => ({
    created_at: new Date(year, 0, 1).getTime() / 1000,
    model_name: 'a',
    username: 'alice',
    quota: 5,
  }))
  const chart = processChartData(rows, 'day')
  const values = chart.spec_line.data[0].values.filter(
    (row: { rawQuota: number }) => row.rawQuota > 0
  )
  expect(values).toHaveLength(2)
  expect(values[0].Time).not.toBe(values[1].Time)
})

test('a real model named Other and a separate aggregate retain their own totals and positions', () => {
  const rows = Array.from({ length: 22 }, (_, i) => ({
    created_at: 1700000000,
    model_name: i === 0 ? 'Other' : `model-${i}`,
    quota: 1,
    count: 22 - i,
  }))
  const chart = processChartData(rows, 'day')
  expect(chart.ranking).toHaveLength(21)
  expect(chart.ranking[0]).toMatchObject({ label: 'Other', value: 22 })
  expect(chart.ranking.at(-1)).toMatchObject({ aggregate: true, value: 3 })
  const area = chart.spec_area.data[0].values.filter(
    (row: { rawQuota: number }) => row.rawQuota > 0
  )
  expect(area).toHaveLength(16)
  expect(
    area.find((row: { rawQuota: number }) => row.rawQuota === 7)
  ).toBeDefined()
  expect(new Set(area.map((row: { Model: string }) => row.Model)).size).toBe(16)
})

test('user ranking limits both the trend and subtotal to the selected top users', () => {
  const data = [
    { username: 'a', created_at: 1700000000, quota: 1 },
    { username: 'b', created_at: 1700000000, quota: 6 },
    { username: 'a', created_at: 1700000001, quota: 7 },
  ]
  const chart = processUserChartData(data, 'day', undefined, 1)
  expect(chart.ranking).toMatchObject([{ label: 'a', value: 8 }])
  expect(chart.subtotal).toBe(8)
  expect(chart.spec_user_trend.data[0].values).toMatchObject([
    { User: 'a', rawQuota: 8 },
  ])
  expect(chart.spec_user_trend.title?.visible).not.toBe(true)
})

test('currency totals use two digits, tooltip reports four and tiny nonzero observations remain measurable', () => {
  const saved = useSystemConfigStore.getState()
  try {
    saved.setConfig({
      currency: { ...DEFAULT_CURRENCY_CONFIG, quotaDisplayType: 'USD' },
    })
    const row = {
      created_at: 1700000000,
      quota: 617283,
      count: 1,
      model_name: 's',
    }
    const chart = processChartData([row], 'hour', undefined, {
      locale: 'en-US',
    })
    expect(chart.totalQuotaDisplay).toBe('$1.23')
    const tooltip = chart.spec_line.tooltip.mark.content[0].value
    expect(tooltip({ rawQuota: row.quota })).toBe('$1.2346')
    expect(tooltip({ rawQuota: 1 })).toBe('$0.000002')
    saved.setConfig({
      currency: { ...DEFAULT_CURRENCY_CONFIG, quotaDisplayType: 'TOKENS' },
    })
    expect(tooltip({ rawQuota: row.quota })).toBe('617,283')
  } finally {
    useSystemConfigStore.setState(saved, true)
  }
})

test('keeps the same three leading models across buckets and exposes the long tail in the tooltip', () => {
  const created_at = 1700000000
  const samples = {
    a: [90, 0],
    b: [80, 0],
    c: [70, 0],
    d: [2, 50],
    Other: [1, 4],
  }
  const rows = Object.entries(samples).flatMap(([model_name, values]) =>
    values.map((quota, hour) => ({
      model_name,
      quota,
      created_at: created_at + hour * 3600,
    }))
  )
  const { spec_line: spec } = processChartData(rows, 'hour', undefined, {
    startTimestamp: created_at,
  })
  const bars = spec.data[0].values
  expect(spec.legends.select).toBe(false)
  expect(bars.map((row: { Model: string }) => row.Model)).toEqual([
    'a',
    'b',
    'c',
    'Other (…)',
    'a',
    'b',
    'c',
    'Other (…)',
  ])
  expect(bars.map((row: { rawQuota: number }) => row.rawQuota)).toEqual([
    90, 80, 70, 3, 0, 0, 0, 54,
  ])
  const rowsForOther = spec.tooltip.dimension.updateContent([
    { key: bars[7].Model, datum: bars[7], value: 54 },
  ])
  expect(rowsForOther).toMatchObject([
    { key: 'Total:' },
    { key: 'Other (…)' },
    { key: '↳ d', hasShape: false },
    { key: '↳ Other', hasShape: false },
  ])
  expect(rowsForOther[0].value).toBe(rowsForOther[1].value)
  const focused = processChartData(rows, 'hour', undefined, {
    startTimestamp: created_at,
    barModel: 'd',
  })
  expect(focused.spec_line.legends.select).toBe(false)
  expect(
    focused.spec_line.data[0].values.map(
      (row: { rawQuota: number }) => row.rawQuota
    )
  ).toEqual([2, 50])
})

test('the column tooltip keeps even the smallest series reachable in a large group', () => {
  const rows = Array.from({ length: 17 }, (_, i) => ({
    created_at: 1700000000,
    model_name: `model-${i}`,
    quota: i + 1,
  }))
  const { tooltip, data } = processChartData(rows, 'hour', undefined, {
    startTimestamp: rows[0].created_at,
  }).spec_line
  expect(tooltip.activeType).toBe('dimension')
  expect(tooltip.enterable).toBe(true)
  const content = tooltip.dimension.updateContent(
    data[0].values.map((datum: { Model: string; rawQuota: number }) => ({
      key: datum.Model,
      value: datum.rawQuota,
      datum,
    }))
  )
  expect(content).toHaveLength(19)
  expect(content[4].key).toBe('Other')
  expect(content.at(-1).key).toBe('↳ model-0')
})

test('quota tooltip totals reflect only the visible series and avoid a second conversion', () => {
  const model = processChartData(
    [{ created_at: 1700000000, model_name: 'a', quota: 500000, count: 1 }],
    'hour',
    undefined,
    { locale: 'en-US' }
  )
  const incoming = [
    { key: 'a', value: 0, datum: { rawQuota: 500000, TimeSum: 2000000 } },
  ]
  const visible = model.spec_line.tooltip.dimension.updateContent(incoming)
  expect(visible[0].value).toBe('$1')
  expect(visible[1].value).toBe('$1')
  expect(incoming[0].value).toBe(0)
})

test('single-bucket trends show a point and hide decorative axes at the chosen theme radius', () => {
  const row = {
    created_at: 1700000000,
    model_name: 'abc',
    username: 'test',
    quota: 1,
    count: 1,
  }
  const options = { startTimestamp: row.created_at, chartRadius: 0 }
  const model = processChartData([row], 'hour', undefined, options)
  const user = processUserChartData([row], 'hour', undefined, 5, options)
  for (const spec of [
    model.spec_model_line,
    model.spec_area,
    user.spec_user_trend,
  ]) {
    expect(spec.point.visible).toBe(true)
    expect(spec.axes[0].domainLine.visible).toBe(false)
    expect(spec.legends.item.shape.style.symbolType).toBe('circle')
    expect(spec.tooltip.style.panel.border.radius).toBe(0)
  }
  expect(model.spec_pie.pie.style.cornerRadius).toBe(0)
  expect(model.spec_line.bar.style.cornerRadius).toBe(0)
})

test.each(['zhCN', 'zhTW', 'en', 'ja', 'fr', 'ru', 'vi', 'not_a_locale'])(
  'uses the selected currency consistently for %s chart labels and totals',
  (language) => {
    const saved = useSystemConfigStore.getState()
    try {
      saved.setConfig({
        currency: {
          ...DEFAULT_CURRENCY_CONFIG,
          quotaDisplayType: 'CNY',
          usdExchangeRate: 7.3,
        },
      })
      const locale = toIntlLocale(language)
      const row = {
        created_at: 1700000000,
        model_name: 'demo',
        count: 123456,
        quota: 617283,
      }
      const chart = processChartData([row], 'hour', undefined, { locale })
      expect(chart.totalCountDisplay).toBe(formatNumber(row.count, locale))
      expect(chart.totalQuotaDisplay).toEqual(
        formatQuotaWithCurrency(row.quota, {
          digitsLarge: 2,
          abbreviate: false,
          locale,
        })
      )
      const expected = formatQuotaWithCurrency(row.quota, {
        digitsLarge: 4,
        abbreviate: false,
        locale,
      })
      expect(chart.spec_line.axes[1].label.formatMethod(row.quota)).toBe(
        expected
      )
      expect(
        chart.spec_area.tooltip.mark.content[0].value({ rawQuota: row.quota })
      ).toBe(expected)
    } finally {
      useSystemConfigStore.setState(saved, true)
    }
  }
)

test('keeps all 50 users reachable in a bounded, scrollable trend tooltip', () => {
  const data = Array.from({ length: 50 }, (_, i) => ({
    created_at: 1700000000,
    username: `u${i}`,
    quota: i + 1,
  }))
  const { tooltip } = processUserChartData(
    data,
    'day',
    undefined,
    50
  ).spec_user_trend
  expect(tooltip.enterable).toBe(true)
  expect(tooltip.style.maxContentHeight).toBe('85%')
  const content = tooltip.dimension.updateContent(
    data.map((datum) => ({ key: datum.username, value: datum.quota }))
  )
  expect(content).toHaveLength(51)
  expect(content.at(-1).key).toBe('u0')
})
