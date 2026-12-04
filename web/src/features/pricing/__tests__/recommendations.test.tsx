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
import { QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { createAppQueryClient } from '@/lib/query-client'
import { Route as PricingRoute } from '@/routes/pricing'

import { Pricing } from '..'
import { DEFAULT_PRICING_PAGE_SIZE, type ViewMode } from '../constants'
import type { ModelOrder } from '../types'

const names = ['alpha', 'beta', 'delta-pro', 'echo-pro', 'omega', 'zulu']
const order = {
  most_used: ['zulu', 'echo-pro', 'delta-pro'],
  pinned: ['omega', 'echo-pro', 'beta'],
}
const clients: ReturnType<typeof createAppQueryClient>[] = []

afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  vi.restoreAllMocks()
})

async function renderCatalog(
  options: {
    view?: ViewMode
    sort?: string
    models?: string[]
    order?: ModelOrder
  } = {}
) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const client = createAppQueryClient(vi.fn())
  clients.push(client)
  client.setQueryData(['status'], {
    HeaderNavModules: { rankings: { enabled: false } },
  })
  client.setQueryData(['notice'], { success: true, data: '' })
  client.setQueryData(['pricing'], {
    success: true,
    data: (options.models ?? names).map((name, i) => ({
      id: i + 1,
      model_name: name,
      quota_type: 0,
      model_ratio: 1,
      completion_ratio: 1,
      enable_groups: ['default'],
    })),
    vendors: [],
    group_ratio: {},
    usable_group: {},
    supported_endpoint: {},
    auto_groups: [],
    model_order: options.order ?? order,
  })
  const root = createRootRoute()
  const catalog = createRoute({
    getParentRoute: () => root,
    path: '/pricing/',
    validateSearch: PricingRoute.options.validateSearch,
    component: Pricing,
  })
  const params = new URLSearchParams({ view: options.view ?? 'card' })
  if (options.sort) params.set('sort', options.sort)
  const router = createRouter({
    routeTree: root.addChildren([catalog]),
    history: createMemoryHistory({ initialEntries: [`/pricing/?${params}`] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )
  await screen.findByRole('textbox')
}

function catalogNames(view: ViewMode) {
  if (view === 'card') {
    return screen
      .getAllByRole('heading', { level: 3 })
      .map((title) => title.textContent)
  }
  return within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) => {
      const cell = within(row).getAllByRole('cell')[0]
      return within(cell).getByTitle(/.+/).textContent
    })
}

describe('model recommendations in the catalog', () => {
  it.each(['card', 'table'] as const)(
    'shows three distinct unnumbered usage medals before paginating in %s view',
    async (view) => {
      const additional = Array.from(
        { length: DEFAULT_PRICING_PAGE_SIZE - 1 },
        (_, i) => `a-${String(i).padStart(2, '0')}`
      )
      const mostUsed = [...order.most_used, 'omega', ...additional]
      const user = userEvent.setup()
      await renderCatalog({
        view,
        models: [...names, ...additional],
        order: { ...order, most_used: mostUsed },
      })
      expect(catalogNames(view)).toEqual([
        'zulu',
        'echo-pro',
        'delta-pro',
        'beta',
        'omega',
        ...additional.slice(0, DEFAULT_PRICING_PAGE_SIZE - 5),
      ])
      const badges = screen.getAllByText('Most used', { exact: true })
      expect(badges).toHaveLength(3)
      const medals = [
        ['Gold medal', 'text-medal-gold'],
        ['Silver medal', 'text-medal-silver'],
        ['Bronze medal', 'text-medal-bronze'],
      ]
      medals.forEach(([name, ink], index) => {
        expect(badges[index]).toHaveClass(ink)
        expect(within(badges[index]).getByRole('img', { name })).toBeVisible()
      })
      const rankedAndPinned =
        view === 'card'
          ? (screen
              .getByRole('heading', { name: 'echo-pro' })
              .closest('[data-slot=card]') as HTMLElement)
          : screen.getByRole('row', { name: /echo-pro/ })
      expect(
        within(rankedAndPinned).getByText('Most used', { exact: true })
      ).toBeVisible()
      expect(
        within(rankedAndPinned).getByText('Pinned recommendation')
      ).toBeVisible()
      await user.click(
        screen.getByRole('button', { name: /^(Go to )?Next page$/i })
      )
      expect(catalogNames(view)).toEqual([
        ...additional.slice(DEFAULT_PRICING_PAGE_SIZE - 5),
        'alpha',
      ])
      expect(screen.queryByText('Most used')).not.toBeInTheDocument()
    }
  )

  it('does not promote an unranked model into the usage leaders after searching', async () => {
    const user = userEvent.setup()
    await renderCatalog()
    await user.type(screen.getByRole('textbox'), 'omega')
    await waitFor(() => expect(catalogNames('card')).toEqual(['omega']))
    expect(screen.getByText('Pinned recommendation')).toBeVisible()
    expect(screen.queryByText('Most used')).not.toBeInTheDocument()
  })

  it('retains pins without usage data', async () => {
    await renderCatalog({ order: { ...order, most_used: [] } })
    expect(catalogNames('card')).toEqual([
      'beta',
      'echo-pro',
      'omega',
      'alpha',
      'delta-pro',
      'zulu',
    ])
    expect(screen.queryByText('Most used')).not.toBeInTheDocument()
    expect(screen.getAllByText('Pinned recommendation')).toHaveLength(3)
  })

  it.each(['card', 'table'] as const)(
    'switches between recommendations and name order without clearing filters in %s view',
    async (view) => {
      const user = userEvent.setup()
      await renderCatalog({ view })
      const sort = screen.getByRole('button', {
        name: 'Sort: Pinned recommendations',
      })
      sort.focus()
      await user.keyboard('{Enter}')
      const menu = await screen.findByRole('menu')
      expect(within(menu).getAllByRole('menuitemradio')).toHaveLength(2)
      expect(
        within(menu).getByRole('menuitemradio', {
          name: 'Pinned recommendations',
        })
      ).toHaveAttribute('aria-checked', 'true')
      const byName = within(menu).getByRole('menuitemradio', {
        name: 'Sort by name',
      })
      byName.focus()
      await user.keyboard('{Enter}')
      const nameTrigger = await screen.findByRole('button', {
        name: 'Sort: Sort by name',
      })
      expect(catalogNames(view)).toEqual(names)
      expect(
        screen.queryByText('Most used', { exact: true })
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText('Pinned recommendation', { exact: true })
      ).not.toBeInTheDocument()

      const search = screen.getByRole('textbox')
      await user.type(search, '-pro')
      await waitFor(() =>
        expect(catalogNames(view)).toEqual(['delta-pro', 'echo-pro'])
      )
      await user.click(nameTrigger)
      expect(
        screen.getByRole('menuitemradio', { name: 'Sort by name' })
      ).toHaveAttribute('aria-checked', 'true')
      await user.click(
        screen.getByRole('menuitemradio', { name: 'Pinned recommendations' })
      )
      await waitFor(() =>
        expect(catalogNames(view)).toEqual(['echo-pro', 'delta-pro'])
      )
      expect(search).toHaveValue('-pro')
      expect(screen.getAllByText('Most used', { exact: true })).toHaveLength(2)
      expect(screen.getByRole('img', { name: 'Silver medal' })).toBeVisible()
      expect(screen.getByRole('img', { name: 'Bronze medal' })).toBeVisible()
      expect(
        screen.getByText('Pinned recommendation', { exact: true })
      ).toBeVisible()
    }
  )

  it('opens shared name-order links in name order', async () => {
    await renderCatalog({ sort: 'name' })
    expect(
      screen.getByRole('button', { name: 'Sort: Sort by name' })
    ).toBeVisible()
    expect(catalogNames('card')).toEqual(names)
  })

  it('orders the table by name when there are no recommendations', async () => {
    await renderCatalog({ view: 'table', order: { most_used: [], pinned: [] } })
    expect(catalogNames('table')).toEqual(names)
    expect(screen.queryByText('Most used')).not.toBeInTheDocument()
    expect(screen.queryByText('Pinned recommendation')).not.toBeInTheDocument()
  })

  it.each(['weekly-leaders', 'input-price-low', 'requests', 'tokens'])(
    'ignores the old %s sort in shared links',
    async (sort) => {
      await renderCatalog({ sort })
      expect(catalogNames('card')).toEqual([
        'zulu',
        'echo-pro',
        'delta-pro',
        'beta',
        'omega',
        'alpha',
      ])
    }
  )
})
