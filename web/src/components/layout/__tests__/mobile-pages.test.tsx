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
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { DirectionProvider } from '@/context/direction-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { About } from '@/features/about'
import { SignUp } from '@/features/auth/sign-up'
import { Docs } from '@/features/docs'
import { docsSearchSchema } from '@/features/docs/lib/search'
import { Pricing } from '@/features/pricing'
import { ModelDetails } from '@/features/pricing/components/model-details'
import { Profile } from '@/features/profile'
import { Rankings } from '@/features/rankings'
import { api } from '@/lib/api'
import { Route as PricingRoute } from '@/routes/pricing'
import { Route as ModelDetailsRoute } from '@/routes/pricing/$modelId'

// Canvas rendering is outside the page gutter contract.
vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

const clients: QueryClient[] = []

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        id: 1,
        username: 'alice',
        display_name: 'Alice',
        role: 1,
        group: 'Default',
        quota: 1000000,
        used_quota: 0,
        request_count: 0,
        setting: '{}',
      },
    },
  })
})

afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  vi.restoreAllMocks()
  localStorage.clear()
})

async function renderPage(path: string, pricingPending = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  clients.push(client)
  client.setQueryData(['status'], {})
  client.setQueryData(['notice'], { success: true, data: '' })
  client.setQueryData(['about-content'], {
    success: true,
    data: '# About this site\n\nSite information.',
  })
  client.setQueryData(['rankings', 'week'], {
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
  const pricing = {
    success: true,
    data: [
      {
        id: 1,
        model_name: 'example-model',
        quota_type: 0,
        model_ratio: 1,
        completion_ratio: 1,
        enable_groups: ['Default'],
      },
    ],
    vendors: [],
    group_ratio: { Default: 1 },
    usable_group: { Default: { desc: '', ratio: 1 } },
    supported_endpoint: {},
    auto_groups: [],
  }
  let finishPricing!: (response: typeof pricing) => void
  let loaded = Promise.resolve()
  if (pricingPending) {
    const pending = new Promise<typeof pricing>((resolve) => {
      finishPricing = resolve
    })
    loaded = client.prefetchQuery({
      queryKey: ['pricing'],
      queryFn: () => pending,
    })
  } else {
    client.setQueryData(['pricing'], pricing)
  }
  const root = createRootRoute()
  const routes = [
    createRoute({
      getParentRoute: () => root,
      path: '/sign-up',
      component: SignUp,
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/pricing/',
      component: Pricing,
      validateSearch: PricingRoute.options.validateSearch,
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/pricing/$modelId/',
      component: ModelDetails,
      validateSearch: ModelDetailsRoute.options.validateSearch,
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/rankings/',
      component: Rankings,
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/docs',
      component: Docs,
      validateSearch: docsSearchSchema,
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/about',
      component: About,
    }),
    createRoute({
      getParentRoute: () => root,
      path: '/profile',
      component: Profile,
    }),
  ]
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <DirectionProvider>
        <ThemeProvider defaultTheme='light'>
          <RouterProvider router={router} />
        </ThemeProvider>
      </DirectionProvider>
    </QueryClientProvider>
  )
  return { pricing, finishPricing, loaded }
}

it.each([
  ['/pricing/', 'Model Square'],
  ['/rankings/', 'Rankings'],
])(
  'uses a 16px mobile gutter around the title and content on %s',
  async (path, title) => {
    await renderPage(path)
    const heading = await screen.findByRole('heading', {
      name: title,
      level: 1,
    })
    const frame = heading.closest('.mx-auto')
    expect(frame).toHaveClass('px-4', 'md:px-6')
    expect(frame).not.toHaveClass('sm:px-6')
  }
)

it('keeps the model square mobile gutter unchanged from loading to ready', async () => {
  const { pricing, finishPricing, loaded } = await renderPage('/pricing/', true)
  const skeleton = await screen.findByRole('status', { name: 'Loading...' })
  expect(skeleton.parentElement).toHaveClass('px-4', 'md:px-6')
  expect(
    document.querySelector('[data-slot=site-header]')?.firstElementChild
  ).toHaveClass('max-w-[1800px]')
  await act(async () => {
    finishPricing(pricing)
    await loaded
  })
  const heading = await screen.findByRole('heading', {
    name: 'Model Square',
    level: 1,
  })
  expect(heading.closest('.mx-auto')).toHaveClass(
    'max-w-[1800px]',
    'px-4',
    'md:px-6'
  )
  expect(
    document.querySelector('[data-slot=site-header]')?.firstElementChild
  ).toHaveClass('max-w-[1800px]')
})

it('aligns the mobile account title with its prompt inside the same panel', async () => {
  await renderPage('/sign-up')
  const heading = await screen.findByRole('heading', {
    name: 'Create an account',
  })
  expect(heading).toHaveClass('text-start')
  const panel = heading.closest('.rounded-panel')
  expect(panel).toHaveClass('bg-card', 'p-5', 'sm:p-8')
  expect(panel).toContainElement(screen.getByRole('link', { name: 'Sign in' }))
})

it('keeps the documentation frame full width on phones', async () => {
  await renderPage('/docs')
  expect(screen.getByRole('main')).toHaveClass('px-4', 'max-md:max-w-none')
})

it.each(['/about', '/profile', '/pricing/example-model/'])(
  'avoids a second mobile gutter around the built-in content on %s',
  async (path) => {
    await renderPage(path)
    const main = screen.getByRole('main')
    const content =
      main.querySelector('[data-slot=section-content]') ??
      main.firstElementChild
    expect(content).toHaveClass('px-0')
    expect(content).not.toHaveClass('sm:px-4', 'sm:px-6')
  }
)
