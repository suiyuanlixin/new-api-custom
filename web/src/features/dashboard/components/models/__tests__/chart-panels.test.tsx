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
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChartColumn } from 'lucide-react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Dashboard } from '@/features/dashboard'
import { api } from '@/lib/api'

import { StatCard } from '../../ui/stat-card'
import { UserCharts } from '../../users/user-charts'
import { ConsumptionDistributionChart } from '../consumption-distribution-chart'
import { LogStatCards } from '../log-stat-cards'
import { ModelCharts } from '../model-charts'

// jsdom has no chart canvas. Keep actual data processing, controls and layout.
vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('keeps small positive samples visible without drawing a bar for zero', () => {
  const { container } = render(
    <StatCard
      title='Requests'
      value={1001}
      icon={ChartColumn}
      sparkline={[0, 1, 1000]}
    />
  )
  const [empty, small, peak] = container.querySelectorAll('.stat-trend-bar')
  expect(empty).toHaveStyle({ height: '0%' })
  expect(empty).not.toHaveClass('min-h-1')
  expect(small).toHaveClass('min-h-1', 'rounded-control')
  expect(peak).toHaveStyle({ height: '100%' })
})

it('keeps model tabs and filters together in a responsive toolbar above the charts', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: [] } })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const page = createRoute({
    getParentRoute: () => auth,
    path: 'dashboard/$section',
    component: Dashboard,
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([page])]),
    history: createMemoryHistory({ initialEntries: ['/dashboard/models'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  const tools = await screen.findByRole('group', { name: 'Dashboard' })
  expect(tools).toHaveClass(
    'rounded-panel',
    'bg-card',
    'p-3',
    'md:p-4',
    'flex-wrap'
  )
  expect(
    within(tools).getByRole('tab', { name: 'Model Call Analytics' })
  ).toHaveAttribute('aria-selected', 'true')
  const tabs = within(tools).getByRole('tablist')
  expect(tabs).toHaveClass('rounded-control', 'p-0.5')
  expect(within(tabs).getByRole('tab', { selected: true })).toHaveClass(
    'rounded-md'
  )
  const filter = within(tools).getByRole('button', { name: 'Filter' })
  expect(filter).toBeEnabled()
  expect(filter).toHaveClass('h-10', '@max-xl/content:flex-1')
  expect(
    within(tools).getByRole('button', { name: 'Preferences' })
  ).toBeEnabled()
  client.clear()
})

it('fills short metric rows without clipping labels or shifting cells after loading', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: [] } })
  render(<LogStatCards />)
  const first = screen.getByRole('group', { name: 'Total Count' })
  const last = screen.getByRole('group', { name: 'Average TPM' })
  expect(first).toHaveAttribute('aria-busy', 'true')
  expect(first.querySelector('[aria-hidden=true]')).toHaveClass(
    '[&>svg]:size-3'
  )
  expect(first).toHaveClass('rounded-tile', 'bg-tone-blue')
  expect(last).toHaveClass('rounded-tile', 'bg-tone-orange')
  expect(first).toHaveClass(
    '@xl/content:col-span-3',
    '@[66rem]/content:col-span-1'
  )
  expect(last).toHaveClass(
    'col-span-2',
    '@xl/content:col-span-4',
    '@[66rem]/content:col-span-1'
  )
  const description = await screen.findByText('Requests per minute')
  expect(description).toHaveClass('text-muted-foreground', 'truncate')
  expect(last).toHaveAttribute('aria-busy', 'false')
  expect(last).toHaveClass('rounded-tile', 'bg-tone-orange')
})

it('shows unavailable values instead of zeroes when the metric request fails', async () => {
  vi.spyOn(api, 'get').mockRejectedValue(new Error('Unavailable'))
  render(<LogStatCards />)
  const metric = screen.getByRole('group', { name: 'Average TPM' })
  await screen.findByText('Tokens per minute')
  expect(metric).toHaveAttribute('aria-busy', 'false')
  expect(metric).toHaveTextContent('--')
  expect(metric).not.toHaveTextContent('0')
})

describe.each([
  {
    Chart: ModelCharts,
    label: 'Model Call Analytics',
    first: 'Call Trend',
    second: 'Call Count Distribution',
  },
  {
    Chart: ConsumptionDistributionChart,
    label: 'Quota Distribution',
    first: 'Bar Chart',
    second: 'Area Chart',
  },
])('$label', ({ Chart, label, first, second }) => {
  it('retains the chart selector and panel height while loading and when empty', async () => {
    const { rerender } = render(<Chart data={[]} loading />)
    const group = screen.getByRole('group', { name: label })
    expect(group).toHaveClass(
      'max-w-full',
      'overflow-x-auto',
      'p-1',
      'rounded-control'
    )
    expect(within(group).getByRole('button', { pressed: true })).toHaveClass(
      'rounded-sm'
    )
    const panel = screen.getByRole('region', { name: label })
    expect(panel).toHaveAttribute('aria-busy', 'true')
    expect(panel).toHaveClass('h-[300px]', 'sm:h-96')
    expect(screen.queryByText('No data available')).not.toBeInTheDocument()

    rerender(<Chart data={[]} />)
    expect(await screen.findByText('No data available')).toBeVisible()
    expect(panel).toHaveAttribute('aria-busy', 'false')
    expect(group).toBeVisible()
  })

  it('keeps one active chart while changing selection with the keyboard', async () => {
    const user = userEvent.setup()
    render(<Chart data={[]} />)
    const active = screen.getByRole('button', { name: first, pressed: true })
    await user.tab()
    expect(active).toHaveFocus()
    await user.keyboard('{ArrowRight}{Enter}')
    expect(
      screen.getByRole('button', { name: second, pressed: true })
    ).toHaveFocus()
    expect(active).toHaveAttribute('aria-pressed', 'false')
    await user.keyboard(' ')
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
  })
})

it('keeps individual models searchable even when the bar legend groups them', async () => {
  const user = userEvent.setup()
  const data = ['a', 'b', 'c', 'd', 'e'].map((model_name, i) => ({
    created_at: 1700000000,
    model_name,
    quota: 5 - i,
  }))
  render(<ConsumptionDistributionChart data={data} />)
  const picker = await screen.findByRole('combobox', { name: 'Model' })
  await user.click(picker)
  await user.click(await screen.findByRole('option', { name: 'e' }))
  expect(picker).toHaveValue('e')
  await user.click(screen.getByRole('button', { name: 'Area Chart' }))
  expect(screen.queryByRole('combobox')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Bar Chart' }))
  await user.click(screen.getByRole('combobox', { name: 'Model' }))
  await user.click(await screen.findByRole('option', { name: 'All models' }))
  expect(screen.getByRole('combobox', { name: 'Model' })).toHaveValue(
    'All models'
  )
})

it('shows a failed business response as unavailable instead of successful zero activity', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: false, message: 'Unavailable', data: [] },
  })
  render(<LogStatCards />)
  await screen.findByText('Requests per minute')
  expect(screen.getByRole('group', { name: 'Total Count' })).toHaveTextContent(
    '--'
  )
})
it('shows model call ranking as full-height rows with full text and a separate unranked aggregate', async () => {
  const rows = Array.from({ length: 22 }, (_, i) => ({
    created_at: 1700000000,
    model_name: `model-${i}`,
    count: 22 - i,
  }))
  render(<ModelCharts data={rows} defaultChartTab='top' />)
  const ranking = await screen.findByRole('list', {
    name: 'Call Count Ranking',
  })
  expect(within(ranking).getAllByRole('listitem')).toHaveLength(20)
  expect(within(ranking).getByText('model-0').closest('li')).toHaveTextContent(
    '22'
  )
  expect(within(ranking).getByText('model-0').closest('li')).toHaveClass(
    'rounded-tile'
  )
  expect(
    ranking.parentElement?.closest('.\\@container\\/ranking')
  ).toBeInTheDocument()
  const indicator = within(ranking).getByRole('progressbar', {
    name: 'model-0',
  })
  expect(indicator).toHaveClass(
    'col-span-2',
    'row-start-2',
    '@xl/ranking:row-start-1',
    '@xl/ranking:col-start-3'
  )
  expect(indicator.closest('li')).toHaveClass('grid-cols-subgrid')
  expect(within(ranking).queryByText('Other')).not.toBeInTheDocument()
  expect(screen.getByText('Other')).toBeVisible()
  expect(ranking.closest('[tabindex="0"]')).toBeNull()
  expect(ranking.closest('.overflow-y-auto')).toBeNull()
})

it.each([5, 10, 20, 50])(
  'shows the top %i users with normal row heights and no nested scroll',
  async (limit) => {
    const rows = Array.from({ length: 51 }, (_, i) => ({
      created_at: 1700000000,
      username: `team-${i}`,
      quota: (52 - i) * 100000,
    }))
    vi.spyOn(api, 'get').mockResolvedValue({
      data: { success: true, data: rows },
    })
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={client}>
        <UserCharts
          filters={{
            timeGranularity: 'hour',
            selectedRange: 1,
            topUserLimit: limit,
          }}
          onFiltersChange={vi.fn()}
        />
      </QueryClientProvider>
    )
    const ranking = await screen.findByRole('list', {
      name: 'User Consumption Ranking',
    })
    expect(within(ranking).getAllByRole('listitem')).toHaveLength(limit)
    expect(within(ranking).getByText(`team-${limit - 1}`)).toBeVisible()
    expect(within(ranking).queryByText(`team-${limit}`)).not.toBeInTheDocument()
    expect(ranking.closest('.overflow-y-auto')).toBeNull()
    expect(ranking.closest('[tabindex="0"]')).toBeNull()
    expect(screen.getAllByText('User Consumption Ranking')).toHaveLength(1)
    client.clear()
  }
)

it('offers retry on failed user requests and shows only successful rows after recovery', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({
      data: { success: false, data: [], message: 'Unavailable' },
    })
    .mockResolvedValueOnce({
      data: {
        success: true,
        data: [
          { created_at: 1700000000, username: 'Recovered', quota: 500000 },
        ],
      },
    })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <UserCharts
        filters={{ timeGranularity: 'day', selectedRange: 7, topUserLimit: 5 }}
        onFiltersChange={vi.fn()}
      />
    </QueryClientProvider>
  )
  const panel = screen.getByRole('region', { name: 'User Consumption Ranking' })
  const retry = await within(panel).findByRole('button', { name: 'Retry' })
  expect(within(panel).queryByText('No data available')).not.toBeInTheDocument()
  await user.click(retry)
  expect(await within(panel).findByText('Recovered')).toBeVisible()
  expect(retry).not.toBeInTheDocument()
  client.clear()
})
