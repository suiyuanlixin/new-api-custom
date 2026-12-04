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
import { createAppQueryClient } from '@/lib/query-client'
import { STATUS_STORAGE_KEY } from '@/lib/status-query'
import { Route as PricingRoute } from '@/routes/pricing'
import { useAuthStore } from '@/stores/auth-store'

import { Pricing } from '..'
import type { ViewMode } from '../constants'

const leaders = [
  { rank: 3, model_name: 'delta-pro' },
  { rank: 1, model_name: 'zulu' },
  { rank: 4, model_name: 'alpha' },
  { rank: 2, model_name: 'echo-pro' },
]
const names = ['alpha', 'delta-pro', 'echo-pro', 'zulu']
const clients: ReturnType<typeof createAppQueryClient>[] = []
const originalUser = useAuthStore.getState().auth.user

afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  useAuthStore.getState().auth.setUser(originalUser)
})

async function renderCatalog(
  options: {
    view?: ViewMode
    sort?: string
    pendingStatus?: 'storage' | 'query'
    models?: string[]
    ranks?: typeof leaders
    staleRanks?: boolean
    access?: { enabled: boolean; requireAuth: boolean }
  } = {}
) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const onServerError = vi.fn()
  const client = createAppQueryClient(onServerError)
  clients.push(client)
  const status = { HeaderNavModules: { rankings: options.access } }
  if (options.pendingStatus === 'storage') {
    localStorage.setItem(STATUS_STORAGE_KEY, JSON.stringify(status))
  } else {
    client.setQueryData(
      ['status'],
      status,
      options.pendingStatus === 'query' ? { updatedAt: 1 } : undefined
    )
  }
  client.setQueryData(['notice'], { success: true, data: '' })
  const pricing = {
    success: true,
    data: (options.models ?? names).map((name, i) => ({
      id: i + 1,
      model_name: name,
      quota_type: 0,
      model_ratio: name === 'alpha' ? 100 : i + 1,
      completion_ratio: 1,
      enable_groups: ['default'],
    })),
    vendors: [],
    group_ratio: {},
    usable_group: {},
    supported_endpoint: {},
    auto_groups: [],
  }
  client.setQueryData(['pricing'], pricing)
  const user = useAuthStore.getState().auth.user
  if (user) client.setQueryData(['pricing', user.id, user.group], pricing)
  if (options.ranks) {
    client.setQueryData(
      ['rankings', 'week'],
      { success: true, data: { models: options.ranks } },
      options.staleRanks ? { updatedAt: 1 } : undefined
    )
  }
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
    history: createMemoryHistory({
      initialEntries: [`/pricing/?${params}`],
    }),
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
  return { client, onServerError }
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

describe('weekly model leaders in the catalog', () => {
  it.each(['card', 'table'] as const)(
    'pins the real winners before pagination in %s view without repeating them',
    async (view) => {
      const otherModels = Array.from(
        { length: 19 },
        (_, i) => `a-${String(i).padStart(2, '0')}`
      )
      await renderCatalog({
        view,
        models: [...otherModels, ...names],
        ranks: leaders,
      })
      if (view === 'table') {
        expect(
          within(screen.getByRole('table')).queryByRole('button', {
            name: 'Model',
          })
        ).not.toBeInTheDocument()
      }
      expect(catalogNames(view).slice(0, 4)).toEqual([
        'zulu',
        'echo-pro',
        'delta-pro',
        'a-00',
      ])
      expect(
        screen.getAllByText(/^7-day rank #/).map((mark) => mark.textContent)
      ).toEqual(['7-day rank #1', '7-day rank #2', '7-day rank #3'])
      await userEvent.setup().click(
        screen.getByRole('button', {
          name: view === 'card' ? 'Next page' : 'Go to next page',
        })
      )
      expect(catalogNames(view)).toEqual(['a-17', 'a-18', 'alpha'])
      expect(screen.queryByText(/^7-day rank #/)).not.toBeInTheDocument()
    }
  )

  it('keeps the original ranks when searching and never promotes fourth place for an unlisted winner', async () => {
    await renderCatalog({
      models: names.filter((name) => name !== 'echo-pro'),
      ranks: leaders,
    })
    expect(catalogNames('card')).toEqual(['zulu', 'delta-pro', 'alpha'])
    expect(screen.queryByText('7-day rank #2')).not.toBeInTheDocument()
    const search = screen.getByRole('textbox')
    await userEvent.setup().type(search, 'pro')
    await waitFor(() => expect(catalogNames('card')).toEqual(['delta-pro']))
    expect(screen.getByText('7-day rank #3')).toBeVisible()
    expect(screen.queryByText('7-day rank #1')).not.toBeInTheDocument()
  })

  it('honors explicit name and price sorts and can switch back to the weekly podium', async () => {
    await renderCatalog({ ranks: leaders })
    const user = userEvent.setup()
    let previous = 'Weekly top three first'
    for (const [sort, order] of [
      ['Name', ['alpha', 'delta-pro', 'echo-pro', 'zulu']],
      ['Input Price: High to Low', ['alpha', 'zulu', 'echo-pro', 'delta-pro']],
      ['Weekly top three first', ['zulu', 'echo-pro', 'delta-pro', 'alpha']],
    ] as const) {
      await user.click(screen.getByRole('button', { name: previous }))
      expect(
        await screen.findByRole('menuitemradio', {
          name: previous,
          checked: true,
        })
      ).toBeVisible()
      await user.click(
        screen.getByRole('menuitemradio', { name: sort, checked: false })
      )
      expect(screen.getByRole('button', { name: sort })).toBeVisible()
      expect(catalogNames('card')).toEqual(order)
      previous = sort
    }
  })

  it.each([
    { enabled: false, requireAuth: false },
    { enabled: true, requireAuth: true },
  ])(
    'hides even a cached podium for visitors when rankings access is $enabled/$requireAuth',
    async (access) => {
      useAuthStore.getState().auth.setUser(null)
      const get = vi.spyOn(api, 'get')
      await renderCatalog({ ranks: leaders, access, staleRanks: true })
      expect(catalogNames('card')).toEqual(names)
      expect(screen.queryByText(/^7-day rank #/)).not.toBeInTheDocument()
      expect(get.mock.calls.some(([url]) => url === '/api/rankings')).toBe(
        false
      )
    }
  )

  it('falls back to the weekly sort for an unsupported sort in a shared link', async () => {
    await renderCatalog({ ranks: leaders, sort: 'retired-sort' })
    expect(catalogNames('card')).toEqual([
      'zulu',
      'echo-pro',
      'delta-pro',
      'alpha',
    ])
    expect(
      screen.getByRole('button', { name: 'Weekly top three first' })
    ).toBeVisible()
  })

  it.each(['storage', 'query'] as const)(
    'does not fetch or show a cached podium while stale access from %s is being checked',
    async (pendingStatus) => {
      let finish!: () => void
      const gate = new Promise<void>((resolve) => {
        finish = resolve
      })
      const denied = {
        HeaderNavModules: { rankings: { enabled: false, requireAuth: false } },
      }
      const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
        if (url !== '/api/status') throw new Error(`Unexpected request: ${url}`)
        await gate
        return { data: { success: true, data: denied } }
      })
      const originalStatus = localStorage.getItem(STATUS_STORAGE_KEY)
      try {
        const { client } = await renderCatalog({
          ranks: leaders,
          staleRanks: true,
          pendingStatus,
        })
        expect(get).toHaveBeenCalledWith('/api/status')
        expect(catalogNames('card')).toEqual(names)
        expect(screen.queryByText(/^7-day rank #/)).not.toBeInTheDocument()
        await act(async () => finish())
        await waitFor(() =>
          expect(client.getQueryData(['status'])).toEqual(denied)
        )
        expect(get.mock.calls.map(([url]) => url)).not.toContain(
          '/api/rankings'
        )
        expect(screen.queryByText(/^7-day rank #/)).not.toBeInTheDocument()
      } finally {
        finish()
        if (originalStatus === null) localStorage.removeItem(STATUS_STORAGE_KEY)
        else localStorage.setItem(STATUS_STORAGE_KEY, originalStatus)
      }
    }
  )

  it('only shows a login-required podium while the visitor is signed in', async () => {
    useAuthStore.getState().auth.setUser({ id: 1, username: 'reader', role: 1 })
    await renderCatalog({
      ranks: leaders,
      access: { enabled: true, requireAuth: true },
    })
    expect(screen.getByText('7-day rank #1')).toBeVisible()
    act(() => useAuthStore.getState().auth.setUser(null))
    expect(catalogNames('card')).toEqual(names)
    expect(screen.queryByText(/^7-day rank #/)).not.toBeInTheDocument()
  })

  it('keeps the ordinary name order with no medals when the weekly board is empty', async () => {
    await renderCatalog({ models: ['zulu', 'alpha'], ranks: [] })
    expect(catalogNames('card')).toEqual(['alpha', 'zulu'])
    expect(screen.getByRole('button', { name: 'Name' })).toBeVisible()
    expect(screen.queryByText(/^7-day rank #/)).not.toBeInTheDocument()
  })

  it.each([401, 403, 500])(
    'keeps the catalog usable when the weekly request returns %i',
    async (status) => {
      const get = vi
        .spyOn(api, 'get')
        .mockRejectedValue({ response: { status } })
      const { client, onServerError } = await renderCatalog()
      await waitFor(() =>
        expect(client.getQueryState(['rankings', 'week'])?.status).toBe('error')
      )
      expect(get).toHaveBeenCalledWith(
        '/api/rankings',
        expect.objectContaining({
          params: { period: 'week' },
          skipAuthRefresh: true,
          skipErrorHandler: true,
        })
      )
      expect(catalogNames('card')).toEqual(names)
      expect(screen.queryByText(/^7-day rank #/)).not.toBeInTheDocument()
      expect(onServerError).not.toHaveBeenCalled()
    }
  )
})
