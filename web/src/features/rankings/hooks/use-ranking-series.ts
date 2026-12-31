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
import { useMemo } from 'react'

import { useDashboardChartTheme } from '@/features/dashboard/hooks/use-dashboard-chart-theme'
import { MAX_STACK_SEGMENTS } from '@/lib/vchart'

import type { ModelHistorySeries, VendorShareSeries } from '../types'

type RankingSeries = { name: string; total: number; share?: number }
type HistoryEntry = { name: string; tokens: number; share: number }
export type RankingPoint = HistoryEntry & {
  ts: string
  label: string
  members?: HistoryEntry[]
}

type History = ModelHistorySeries | VendorShareSeries

export function groupRankingHistory(history: History) {
  // The API orders series by period volume. Its existing long tail belongs in
  // the combined band, even when that band is larger than any single model.
  const source: RankingSeries[] =
    'models' in history ? history.models : history.vendors
  let series = source
  const grouped = source.length > MAX_STACK_SEGMENTS
  if (grouped) {
    const leaders = source
      .filter((row) => row.name !== 'Others')
      .slice(0, MAX_STACK_SEGMENTS - 1)
    const remaining = source.filter((row) => !leaders.includes(row))
    const other: RankingSeries = {
      name: 'Others',
      total: remaining.reduce((sum, row) => sum + row.total, 0),
    }
    if ('vendors' in history) {
      other.share = remaining.reduce((sum, row) => sum + (row.share ?? 0), 0)
    }
    series = [...leaders, other]
  }

  const order = new Map(series.map(({ name }, index) => [name, index]))
  const points: RankingPoint[] = []
  const byTime = new Map<string, RankingPoint & { members: HistoryEntry[] }>()
  for (const point of history.points) {
    const { ts, label, tokens } = point
    const name = 'model' in point ? point.model : point.vendor
    const share = 'share' in point ? point.share : 0
    if (!grouped || (name !== 'Others' && order.has(name))) {
      points.push({ ts, label, name, tokens, share })
      continue
    }
    let group = byTime.get(ts)
    if (!group) {
      group = { ts, label, name: 'Others', tokens: 0, share: 0, members: [] }
      byTime.set(ts, group)
      points.push(group)
    }
    group.tokens += tokens
    group.share += share
    group.members.push({ name, tokens, share })
  }
  points.sort(
    (a, b) =>
      a.ts.localeCompare(b.ts) ||
      (order.get(a.name) ?? series.length) -
        (order.get(b.name) ?? series.length)
  )
  return { series, points }
}

export function useRankingSeries(history: History) {
  const theme = useDashboardChartTheme('models')
  const { series, points } = useMemo(
    () => groupRankingHistory(history),
    [history]
  )
  const colors = useMemo(
    () =>
      new Map(series.map(({ name }, index) => [name, theme.palette[index]])),
    [series, theme.palette]
  )
  return { ...theme, colors, series, points }
}
