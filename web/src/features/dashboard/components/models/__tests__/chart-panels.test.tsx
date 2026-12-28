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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Dashboard } from '@/features/dashboard'
import { api } from '@/lib/api'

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
  const filter = within(tools).getByRole('button', { name: 'Filter' })
  expect(filter).toBeEnabled()
  expect(filter).toHaveClass('h-9', '@max-xl/content:flex-1')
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
    expect(group).toHaveClass('max-w-full', 'overflow-x-auto')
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
