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
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'

import { Rankings } from '..'
import { GrowthText } from '../components/growth-text'
import type { RankingsSnapshot } from '../types'

// Browser canvas rendering is outside this page-spacing regression.
vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))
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

describe('rankings layout', () => {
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

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Rankings',
    })
    const hero = heading.closest('section')
    const page = hero?.parentElement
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
    expect(skeletons).toHaveLength(3)
    expect(skeletons?.[0].parentElement).toHaveClass(
      'flex',
      'flex-col',
      'gap-3',
      'md:gap-4'
    )
    for (const skeleton of skeletons ?? []) {
      expect(skeleton).toHaveClass('rounded-business')
    }

    await act(async () => {
      finishLoading({
        success: true,
        data: {
          models: [],
          vendors: [],
          top_movers: [],
          top_droppers: [],
          models_history: { points: [], models: [], buckets: 0 },
          vendor_share_history: { points: [], vendors: [], buckets: 0 },
        },
      })
      await loaded
    })

    const models = await screen.findByRole('heading', { name: 'Top Models' })
    const marketShare = screen.getByRole('heading', { name: 'Market Share' })
    const pulse = screen
      .getByRole('heading', { name: 'Trending up' })
      .closest('section')
    expect(models.closest('section')?.parentElement).toBe(page)
    expect(marketShare.closest('section')?.parentElement).toBe(page)
    expect(pulse?.parentElement).toBe(page)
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
