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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'

import { Rankings } from '..'
import { GrowthText } from '../components/growth-text'
import { groupRankingHistory } from '../hooks/use-ranking-series'
import type { RankingsSnapshot } from '../types'

// Inspect the category contract sent to the canvas rather than drawing in jsdom.
type ChartProps = {
  spec: {
    data: Array<{ values: Array<Record<string, string>> }>
    xField: string
    tooltip: {
      activeType: string
      dimension: {
        title: { value: (datum: Record<string, string>) => string }
        content: Array<{
          key: (datum: Record<string, string>) => string
          value: (datum: Record<string, string>) => number
        }>
        updateContent: (
          rows: Array<{
            key: string
            value: number
            datum: Record<string, string>
          }>
        ) => Array<{ key: string; value: string }>
      }
    }
    axes: Array<{ label: { formatMethod: (value: string) => string } }>
  }
}
vi.mock('@visactor/react-vchart', () => ({
  VChart: ({ spec }: ChartProps) => {
    const keys = [
      ...new Set(spec.data[0].values.map((row) => row[spec.xField])),
    ]
    const titles = spec.data[0].values.map((item) =>
      spec.tooltip.dimension.title.value(item)
    )
    const { content, updateContent } = spec.tooltip.dimension
    const firstBucket = spec.data[0].values.filter(
      (row) => row[spec.xField] === keys[0]
    )
    const rows = updateContent(
      firstBucket.map((datum) => ({
        key: content[0].key(datum),
        value: content[0].value(datum),
        datum,
      }))
    )
    return (
      <div
        role='img'
        data-tooltip={spec.tooltip.activeType}
        aria-description={rows
          .map((row) => `${row.key} ${row.value}`)
          .join(' / ')}
        aria-label={keys.map(spec.axes[0].label.formatMethod).join(', ')}
        title={titles.join(' / ')}
      />
    )
  },
}))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const queryClients: QueryClient[] = []

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  queryClients.splice(0).forEach((client) => client.clear())
  window.localStorage.clear()
})

async function renderRankings() {
  window.localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  queryClients.push(client)
  client.setQueryData(['status'], {})
  client.setQueryData(['notice'], { success: true, data: '' })

  let finishLoading!: (response: {
    success: boolean
    data: RankingsSnapshot
  }) => void
  const response = new Promise<{
    success: boolean
    data: RankingsSnapshot
  }>((resolve) => {
    finishLoading = resolve
  })
  const loaded = client.prefetchQuery({
    queryKey: ['rankings', 'week'],
    queryFn: () => response,
  })

  const rootRoute = createRootRoute()
  const rankingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/rankings/',
    component: Rankings,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([rankingsRoute]),
    history: createMemoryHistory({ initialEntries: ['/rankings/'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )

  return async (data: RankingsSnapshot) => {
    await act(async () => {
      finishLoading({ success: true, data })
      await loaded
    })
    return client
  }
}

const ranked: RankingsSnapshot = {
  models: ['Alpha', 'Beta', 'Gamma', 'Delta'].map((model_name, index) => ({
    model_name,
    vendor: 'Acme',
    vendor_icon: 'OpenAI',
    rank: index + 1,
    total_tokens: 100 - index * 10,
    share: 0.1,
    category: 'all',
    growth_pct: 1,
  })),
  vendors: [
    {
      rank: 1,
      vendor: 'Acme',
      total_tokens: 410,
      share: 1,
      growth_pct: 0,
      models_count: 4,
      top_model: 'Alpha',
    },
  ],
  top_movers: [
    {
      model_name: 'Beta',
      vendor: 'Acme',
      current_rank: 2,
      rank_delta: 1,
      growth_pct: 2,
    },
  ],
  top_droppers: [
    {
      model_name: 'Delta',
      vendor: 'Acme',
      current_rank: 4,
      rank_delta: -2,
      growth_pct: -1,
    },
  ],
  models_history: {
    points: [
      {
        ts: '2026-12-28',
        label: 'Dec 28',
        model: 'Alpha',
        vendor: 'Acme',
        tokens: 100,
      },
      {
        ts: '2026-12-28',
        label: 'Dec 28',
        model: 'Others',
        vendor: 'Various',
        tokens: 310,
      },
    ],
    models: [
      { name: 'Alpha', vendor: 'Acme', total: 100 },
      { name: 'Others', vendor: 'Various', total: 310 },
    ],
    buckets: 1,
  },
  vendor_share_history: {
    points: [
      {
        ts: '2026-12-28',
        label: 'Dec 28',
        vendor: 'Acme',
        tokens: 410,
        share: 1,
      },
    ],
    vendors: [{ name: 'Acme', total: 410, share: 1 }],
    buckets: 1,
  },
}

describe('rankings layout', () => {
  it('retains the leaderboard on a failed background refresh until a retry succeeds', async () => {
    const user = userEvent.setup()
    const finish = await renderRankings()
    const client = await finish(ranked)
    await screen.findByRole('list', { name: 'LLM Leaderboard' })
    vi.spyOn(api, 'get')
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValueOnce({ data: { success: true, data: ranked } })
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['rankings', 'week'] })
    })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Refresh failed. Showing the last successfully fetched data.'
    )
    expect(screen.getByRole('list', { name: 'LLM Leaderboard' })).toBeVisible()
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(screen.getByRole('list', { name: 'LLM Leaderboard' })).toBeVisible()
  })

  it('uses three named models plus Other and retains each tooltip contribution and bucket total', async () => {
    const names = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Others']
    const history = {
      buckets: 2,
      models: names.map((name, i) => ({
        name,
        vendor: 'Acme',
        total: [100, 80, 60, 40, 120][i],
      })),
      points: ['one', 'two'].flatMap((ts, n) =>
        names.map((model, i) => ({
          ts,
          label: '08:00',
          model,
          vendor: 'Acme',
          tokens: n ? [50, 40, 30, 35, 50][i] : [50, 40, 30, 5, 70][i],
        }))
      ),
    }
    const { series, points } = groupRankingHistory(history)
    expect(series.map((row) => row.name)).toEqual([
      'Alpha',
      'Beta',
      'Gamma',
      'Others',
    ])
    expect(series.at(-1)?.total).toBe(160)
    expect(
      points.filter((row) => row.name === 'Others').map((row) => row.tokens)
    ).toEqual([75, 85])
    expect(points[3].members?.map((row) => row.name)).toEqual([
      'Delta',
      'Others',
    ])
    expect(points[3].members?.map((row) => row.tokens)).toEqual([5, 70])
    const finish = await renderRankings()
    await finish({ ...ranked, models_history: history })
    const chart = await screen.findByRole('img', { name: '08:00, 08:00' })
    expect(chart).toHaveAccessibleDescription(
      /195 \/ Alpha 50 \/ Beta 40 \/ Gamma 30 \/ Other 75 \/ ↳ Delta 5 \/ ↳ Remaining 70$/
    )
  })

  it('keeps vendor percentages and token counts together when folding the remaining vendors', async () => {
    const vendors = ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({
      name,
      total: [40, 30, 20, 6, 4][i],
      share: [0.4, 0.3, 0.2, 0.06, 0.04][i],
    }))
    const history = {
      buckets: 1,
      vendors,
      points: vendors.map((row) => ({
        ts: 'one',
        label: 'Monday',
        vendor: row.name,
        tokens: row.total,
        share: row.share,
      })),
    }
    const { series, points } = groupRankingHistory(history)
    expect(series.at(-1)).toMatchObject({
      name: 'Others',
      total: 10,
      share: 0.1,
    })
    expect(points.at(-1)).toMatchObject({
      name: 'Others',
      tokens: 10,
      share: 0.1,
    })
    expect(points).toHaveLength(4)
    const finish = await renderRankings()
    await finish({ ...ranked, vendor_share_history: history })
    const chart = await screen.findByRole('img', { name: 'Monday' })
    expect(chart).toHaveAccessibleDescription(
      /Other 10.0% · 10 \/ ↳ D 6.0% · 6 \/ ↳ E 4.0% · 4/
    )
  })

  it('keeps two dates with the same displayed hour on separate chart ticks', async () => {
    const finish = await renderRankings()
    const point = ranked.models_history.points[0]
    await finish({
      ...ranked,
      models_history: {
        models: ranked.models_history.models.slice(0, 1),
        buckets: 2,
        points: [
          { ...point, ts: '2026-12-27T08:00:00Z', label: '08:00', tokens: 60 },
          { ...point, ts: '2026-12-28T08:00:00Z', label: '08:00', tokens: 40 },
        ],
      },
    })
    const chart = await screen.findByRole('img', { name: '08:00, 08:00' })
    expect(chart).toHaveAttribute('data-tooltip', 'dimension')
    expect(chart).toHaveAttribute(
      'title',
      '08:00 · 2026-12-27 08:00 UTC / 08:00 · 2026-12-28 08:00 UTC'
    )
  })

  it('keeps a year of weekly bars horizontally scrollable within the chart panel', async () => {
    const finish = await renderRankings()
    const points = Array.from({ length: 52 }, (_, index) => ({
      ...ranked.models_history.points[0],
      ts: new Date(Date.UTC(2026, 0, 1 + index * 7)).toISOString(),
      label: `Week ${index + 1}`,
    }))
    await finish({
      ...ranked,
      models_history: { ...ranked.models_history, points, buckets: 52 },
    })
    const chart = await screen.findByRole('img', { name: /Week 1, Week 2/ })
    expect(chart.getAttribute('title')).toMatch(/^Week 1 \/ Week 2/)
    expect(chart.closest('.overflow-x-auto')).not.toBeNull()
    expect(
      Number.parseFloat(chart.parentElement?.style.minWidth ?? '0')
    ).toBeGreaterThanOrEqual(52 * 12)
  })

  it('shows the brand at all widths and highlights model and vendor links only on hover or keyboard focus', async () => {
    const user = userEvent.setup()
    const finish = await renderRankings()
    await finish(ranked)
    const list = await screen.findByRole('list', { name: 'LLM Leaderboard' })
    const first = within(list).getAllByRole('listitem')[0]
    const logo = (await within(first).findByTitle('OpenAI')).closest('svg')
    expect(logo).toBeVisible()
    expect(logo?.closest('.hidden')).toBeNull()
    const [model, vendor] = within(first).getAllByRole('link')
    for (const link of [model, vendor]) {
      expect(link).not.toHaveClass('underline')
      expect(link).toHaveClass('hover:text-primary', 'focus-visible:ring-2')
    }
    model.focus()
    await user.tab()
    expect(vendor).toHaveFocus()
  })

  it('includes the Other series in the rolling seven-day total and exposes its legend details by keyboard', async () => {
    const finish = await renderRankings()
    await finish(ranked)
    const chart = await screen.findByRole('region', { name: 'Top Models' })
    expect(
      within(chart).getByRole('img', { name: 'Dec 28' })
    ).toHaveAccessibleDescription(/410 \/ Alpha 100 \/ Other 310$/)
    expect(within(chart).getByText('410')).toBeVisible()
    expect(
      within(chart).getByText('Daily token usage by model over the last 7 days')
    ).toBeVisible()
    expect(
      screen.getByText('Daily token share by vendor over the last 7 days')
    ).toBeVisible()
    const other = within(chart)
      .getByText('Other')
      .closest<HTMLElement>('[data-slot=tooltip-trigger]')
    expect(other).toHaveAttribute('tabindex', '0')
    const user = userEvent.setup()
    within(chart)
      .getByText('Alpha')
      .closest<HTMLElement>('[data-slot=tooltip-trigger]')
      ?.focus()
    await user.tab()
    expect(other).toHaveFocus()
    expect(await screen.findByText(/Other · 310 tokens/)).toBeVisible()
  })

  it('keeps each ranked entry on a separate surface with linked model and vendor in reading order', async () => {
    const finish = await renderRankings()
    await finish(ranked)
    const list = await screen.findByRole('list', { name: 'LLM Leaderboard' })
    expect(list).toHaveClass(
      'grid-cols-1',
      'md:grid-cols-2',
      'gap-x-3',
      'gap-y-2'
    )
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(4)
    for (const [index, name] of ['Alpha', 'Beta', 'Gamma', 'Delta'].entries()) {
      const row = items[index]
      expect(row).toHaveClass('bg-muted', 'rounded-tile')
      expect(within(row).getByRole('link', { name })).toHaveAttribute(
        'href',
        `/pricing/${name}`
      )
      expect(within(row).getByRole('link', { name: 'Acme' })).toHaveAttribute(
        'href',
        '/pricing?vendor=Acme'
      )
    }
    expect(within(items[0]).getByText('1')).toHaveClass('bg-podium-gold')
    expect(within(items[1]).getByText('2')).toHaveClass('bg-podium-silver')
    expect(within(items[2]).getByText('3')).toHaveClass('bg-podium-bronze')
    for (const name of ['By model author', 'Trending up', 'Trending down']) {
      const rowList = screen.getByRole('list', { name })
      expect(within(rowList).getByRole('listitem')).toHaveClass(
        'bg-muted',
        'rounded-tile'
      )
    }
  })

  it.each([
    [0, 'text-muted-foreground'],
    [3.2, 'text-success'],
    [-1.5, 'text-destructive'],
  ] as const)(
    'uses the corresponding semantic text color for growth %s',
    (value, tone) => {
      render(<GrowthText value={value} />)
      expect(screen.getByText(/%/)).toHaveClass(tone)
    }
  )

  it('uses the same catalog spacing around the period selector and between cards while loading and after loading', async () => {
    const finish = await renderRankings()
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Rankings',
    })
    const hero = heading.closest('section')
    const page = hero?.parentElement
    expect(screen.getByRole('main')).toBe(page)
    expect(page).toHaveAttribute('id', 'content')
    expect(page).toHaveAttribute('tabindex', '-1')
    expect(hero).not.toHaveClass('pt-5')
    expect(hero).not.toHaveClass('sm:pt-7')
    expect(page).toHaveClass(
      'flex',
      'flex-col',
      'gap-3',
      'md:gap-4',
      'pt-20',
      'md:pt-24'
    )
    const skeletons = page?.querySelectorAll('[data-slot=skeleton]')
    expect(skeletons).toHaveLength(5)
    expect(skeletons?.[0].parentElement).toHaveClass(
      'flex',
      'flex-col',
      'gap-3',
      'md:gap-4'
    )
    for (const skeleton of skeletons ?? []) {
      expect(skeleton).toHaveClass('rounded-business')
    }

    await finish({
      models: [],
      vendors: [],
      top_movers: [],
      top_droppers: [],
      models_history: { points: [], models: [], buckets: 0 },
      vendor_share_history: { points: [], vendors: [], buckets: 0 },
    })

    const models = await screen.findByRole('heading', { name: 'Top Models' })
    const marketShare = screen.getByRole('heading', { name: 'Market Share' })
    const pulse = screen
      .getByRole('heading', { name: 'Trending up' })
      .closest('section')
    expect(models.closest('section')?.parentElement).toBe(page)
    expect(marketShare.closest('section')?.parentElement).toBe(page)
    expect(pulse?.parentElement).toBe(page)
    for (const name of ['LLM Leaderboard', 'By model author']) {
      expect(
        screen.getByRole('heading', { name }).closest('section')?.parentElement
      ).toBe(page)
    }
    for (const title of [models, marketShare]) {
      expect(title.closest('section')).toHaveClass(
        'bg-card',
        'rounded-business',
        'shadow-panel'
      )
    }
    for (const message of screen.getAllByText('No history data available')) {
      expect(message).toHaveClass(
        'bg-muted',
        'rounded-tile',
        'text-muted-foreground',
        'min-h-24'
      )
      expect(message.closest('.h-60')).toBeNull()
    }
    expect(pulse).toHaveClass('gap-3', 'md:gap-4')
    expect(
      screen
        .getByRole('heading', { name: 'Trending up' })
        .closest('[data-slot=card]')
    ).toHaveClass('rounded-business', 'shadow-panel')
    expect(screen.getByText('No notable climbers right now')).toHaveClass(
      'text-muted-foreground'
    )
    expect(page?.querySelector('[data-slot=skeleton]')).toBeNull()
  })
})
