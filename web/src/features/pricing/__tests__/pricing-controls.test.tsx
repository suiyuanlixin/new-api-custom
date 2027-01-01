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
  within,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { Route as PricingRoute } from '@/routes/pricing'
import { Route as ModelDetailsRoute } from '@/routes/pricing/$modelId'

import { Pricing } from '..'
import { EmptyState } from '../components/empty-state'
import { LoadingSkeleton } from '../components/loading-skeleton'
import { ModelDetails } from '../components/model-details'
import { PricingHeader } from '../components/pricing-header'
import { PricingSidebar } from '../components/pricing-sidebar'
import {
  PricingToolbar,
  type PricingToolbarProps,
} from '../components/pricing-toolbar'
import { extractAllTags, filterByQuotaType } from '../lib/filters'
import type { PricingModel } from '../types'

const queryClients: QueryClient[] = []

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  queryClients.splice(0).forEach((client) => client.clear())
})

function toolbarProps(): PricingToolbarProps {
  return {
    filteredCount: 2,
    totalCount: 2,
    sortBy: 'name',
    tokenUnit: 'M',
    viewMode: 'card',
    quotaTypeFilter: 'all',
    endpointTypeFilter: 'all',
    vendorFilter: 'all',
    groupFilter: 'all',
    tagFilter: 'all',
    onSortChange: vi.fn(),
    onTokenUnitChange: vi.fn(),
    onViewModeChange: vi.fn(),
    onQuotaTypeChange: vi.fn(),
    onEndpointTypeChange: vi.fn(),
    onVendorChange: vi.fn(),
    onGroupChange: vi.fn(),
    onTagChange: vi.fn(),
    vendors: [],
    groups: ['default', 'premium'],
    groupRatios: { default: 1, premium: 3 },
    tags: [],
    models: [],
    hasActiveFilters: false,
    activeFilterCount: 0,
    onClearFilters: vi.fn(),
  }
}

describe('pricing controls', () => {
  it.each(['compare', 'Compare', '~compare'])(
    'opens the model named %s without taking over the comparison link',
    async (modelId) => {
      const root = createRootRoute()
      const comparison = createRoute({
        getParentRoute: () => root,
        path: '/pricing/compare',
      })
      const details = createRoute({
        getParentRoute: () => root,
        path: '/pricing/$modelId',
        params: ModelDetailsRoute.options.params,
      })
      const router = createRouter({
        routeTree: root.addChildren([comparison, details]),
        history: createMemoryHistory({ initialEntries: ['/pricing/compare'] }),
      })
      await router.load()
      expect(router.state.matches.at(-1)?.routeId).toBe(comparison.id)
      await router.navigate({ to: '/pricing/$modelId', params: { modelId } })
      expect(router.state.matches.at(-1)?.routeId).toBe(details.id)
      expect(router.state.matches.at(-1)?.params).toMatchObject({ modelId })
    }
  )

  it.each([
    ['card', 'Details'],
    ['table', 'row'],
    ['table', 'keyboard'],
  ] as const)(
    'opens model details from the %s view via %s and restores the catalog filters on return',
    async (view, action) => {
      vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      })
      queryClients.push(client)
      client.setQueryData(['status'], {})
      client.setQueryData(['notice'], { success: true, data: '' })
      const modelName = 'provider/example-model'
      client.setQueryData(['perf-metrics', modelName], {
        success: true,
        data: {
          groups: [],
          summary: { avg_latency_ms: 1200, avg_tps: 42, success_rate: 99.8 },
        },
      })
      client.setQueryData(['pricing'], {
        success: true,
        data: [
          {
            id: 1,
            model_name: modelName,
            quota_type: 0,
            model_ratio: 1,
            completion_ratio: 1,
            enable_groups: ['default'],
          },
          {
            id: 2,
            model_name: 'unrelated-model',
            quota_type: 0,
            model_ratio: 1,
            completion_ratio: 1,
            enable_groups: ['default'],
          },
        ],
        vendors: [],
        group_ratio: { default: 1 },
        usable_group: { default: { desc: '', ratio: 1 } },
        supported_endpoint: {},
        auto_groups: [],
      })
      const rootRoute = createRootRoute()
      const pricingRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: '/pricing/',
        validateSearch: PricingRoute.options.validateSearch,
        component: Pricing,
      })
      const detailsRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: '/pricing/$modelId/',
        validateSearch: ModelDetailsRoute.options.validateSearch,
        component: ModelDetails,
      })
      const router = createRouter({
        routeTree: rootRoute.addChildren([pricingRoute, detailsRoute]),
        history: createMemoryHistory({
          initialEntries: [`/pricing/?group=default&view=${view}`],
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
      const user = userEvent.setup()
      expect(await screen.findByText('unrelated-model')).toBeVisible()
      const catalog = screen.getByRole('main')
      expect(catalog).toHaveAttribute('id', 'content')
      expect(catalog).toHaveAttribute('tabindex', '-1')
      expect(within(catalog).getByRole('textbox')).toBeVisible()
      await user.type(await screen.findByRole('textbox'), 'provider/')
      await waitFor(() =>
        expect(screen.queryByText('unrelated-model')).toBeNull()
      )
      await user.click(screen.getByRole('button', { name: '/1K' }))
      if (view === 'card') {
        await user.click(screen.getByRole('button', { name: 'Details' }))
      } else if (action === 'keyboard') {
        const link = within(screen.getByRole('table')).getByRole('link', {
          name: modelName,
        })
        const url = new URL((link as HTMLAnchorElement).href)
        expect(url.pathname).toBe('/pricing/provider%2Fexample-model')
        expect(url.searchParams.get('search')).toBe('provider/')
        expect(url.searchParams.get('tokenUnit')).toBe('K')
        link.focus()
        await user.keyboard('{Enter}')
      } else {
        await user.click(
          within(screen.getByRole('table')).getByRole('cell', {
            name: modelName,
          })
        )
      }

      const heading = await screen.findByRole('heading', {
        level: 1,
        name: modelName,
      })
      const main = screen.getByRole('main')
      expect(main).toContainElement(heading)
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(router.state.location.pathname).toBe(
        '/pricing/provider%2Fexample-model'
      )
      expect(router.state.location.search).toMatchObject({
        search: 'provider/',
        view,
        group: 'default',
        tokenUnit: 'K',
      })
      expect(within(main).getAllByRole('tab')).toHaveLength(2)
      expect(
        within(main).getByRole('tablist').closest('[data-slot=tabs]')
      ).toHaveClass('rounded-panel', 'p-2.5', 'md:p-3')
      expect(within(main).getByRole('table')).toHaveClass(
        'border-separate',
        '[&_tbody]:bg-transparent',
        '[&_thead]:bg-transparent'
      )
      expect(within(main).getByText('TPS')).toBeVisible()
      if (view === 'card') {
        await user.click(within(main).getByRole('button', { name: 'Back' }))
      } else {
        await act(async () => router.history.back())
      }
      expect(
        await screen.findByRole('heading', { name: 'Model Square' })
      ).toBeVisible()
      expect(screen.getByRole('textbox')).toHaveValue('provider/')
      expect(screen.getByRole('button', { name: '/1K' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
    }
  )

  it('keeps the unfiltered model total readable when a filter is applied', () => {
    render(<PricingToolbar {...toolbarProps()} filteredCount={1} />)
    expect(screen.getByText('/ 2')).toHaveClass('text-muted-foreground')
  })

  it('wraps a long unmatched query in the results panel and keeps the reset action available', async () => {
    const user = userEvent.setup()
    const onClearFilters = vi.fn()
    const searchQuery = 'provider-super-long-model-name-without-any-matches'
    render(
      <EmptyState
        searchQuery={searchQuery}
        hasActiveFilters={false}
        onClearFilters={onClearFilters}
      />
    )
    expect(
      screen
        .getByText(/provider-super-long-model-name/)
        .closest('[data-slot=empty]')
    ).toHaveClass('bg-card', 'rounded-panel', 'wrap-anywhere')
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }))
    expect(onClearFilters).toHaveBeenCalledOnce()
  })

  it('reserves space for compare, copy and details beside each loading card title', () => {
    render(<LoadingSkeleton />)
    const loading = screen.getByRole('status', { name: 'Loading...' })
    const headers = loading.querySelectorAll('[data-slot=card-header]')
    expect(headers.length).toBeGreaterThan(0)
    for (const header of headers) {
      const actions = header.lastElementChild
      expect(actions).toHaveClass(
        'flex',
        'shrink-0',
        'gap-2',
        '@max-[20rem]/card-header:basis-full'
      )
      expect(actions?.querySelectorAll('[data-slot=skeleton]')).toHaveLength(3)
      expect(
        header
          .closest('[data-slot=card]')
          ?.querySelector('[data-slot=card-footer]')
      ).toBeNull()
    }
  })

  it('keeps the current header frame while loading and exposes real search controls when ready', () => {
    const { container, rerender } = render(<PricingHeader loading />)
    const header = container.querySelector('header')
    expect(header).toHaveAttribute('aria-busy', 'true')
    expect(header).toHaveClass('mb-3', 'md:mb-4')
    const card = header?.querySelector('[data-slot=card]')
    expect(card).toHaveClass('rounded-hero', 'shadow-panel', 'bg-card')
    expect(card?.querySelector('.grid')).toHaveClass(
      'lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]'
    )
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    rerender(
      <PricingHeader
        count={42}
        searchInput=''
        onSearchChange={vi.fn()}
        onClearSearch={vi.fn()}
      />
    )
    expect(container.querySelector('header')).not.toHaveAttribute('aria-busy')
    expect(screen.getByRole('textbox')).toBeVisible()
    expect(
      screen.getByText('This site currently has 42 models enabled')
    ).toBeVisible()
  })

  it('loads the catalog in the current header layout and keeps the requested table columns', () => {
    render(<LoadingSkeleton viewMode='table' />)
    const loading = screen.getByRole('status', { name: 'Loading...' })
    expect(loading).toHaveAttribute('aria-busy', 'true')
    expect(loading.querySelector('header')).not.toBeNull()
    const table = within(loading).getByRole('table', { hidden: true })
    expect(
      within(table).getAllByRole('columnheader', { hidden: true }).length
    ).toBeGreaterThan(3)
    expect(table.closest('.rounded-business')).toHaveClass(
      'bg-card',
      'overflow-hidden'
    )
    expect(within(table).queryByText('No Models Found')).not.toBeInTheDocument()
    expect(loading.querySelector('.xl\\:block .rounded-tile')).toHaveClass(
      'bg-muted'
    )
  })

  it('keeps model search accessible in the catalog heading', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onClear = vi.fn()
    const { rerender } = render(
      <PricingHeader
        count={42}
        searchInput=''
        onSearchChange={onChange}
        onClearSearch={onClear}
      />
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Model Square' })
    ).toBeVisible()
    expect(
      screen.getByText('This site currently has 42 models enabled')
    ).toBeVisible()
    const search = screen.getByPlaceholderText(
      'Search model name, provider, endpoint, or tag...'
    )
    await user.click(search)
    await user.type(search, 'g')
    expect(onChange).toHaveBeenCalledWith('g')
    rerender(
      <PricingHeader
        count={42}
        searchInput='g'
        onSearchChange={onChange}
        onClearSearch={onClear}
      />
    )
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(onClear).toHaveBeenCalledOnce()
  })
  it.each<{
    name: string
    pricing: Partial<PricingModel>
    matches: string[]
  }>([
    { name: 'legacy token pricing', pricing: {}, matches: ['token'] },
    {
      name: 'legacy per-request pricing',
      pricing: { quota_type: 1, model_price: 0.01 },
      matches: ['request'],
    },
    {
      name: 'dynamic fixed pricing with a legacy token quota type',
      pricing: {
        billing_mode: 'tiered_expr',
        billing_expr: 'tier("request", fixed(0.01))',
      },
      matches: ['request'],
    },
    {
      name: 'free dynamic per-request pricing',
      pricing: {
        billing_mode: 'tiered_expr',
        billing_expr: 'v1:tier("free", fixed(0))',
      },
      matches: ['request'],
    },
    {
      name: 'request-dependent fixed tiers with an extra multiplier',
      pricing: {
        billing_mode: 'tiered_expr',
        billing_expr:
          '(param("quality") == "hd" ? tier("hd", fixed(0.02)) : tier("base", fixed(0.01))) * (header("x-fast") == "true" ? 2 : 1)',
      },
      matches: ['request'],
    },
    {
      name: 'mixed pricing across nested time tiers classified only as token-based',
      pricing: {
        billing_mode: 'tiered_expr',
        billing_expr:
          'hour("UTC") < 12 ? (len < 1000 ? tier("short", fixed(0.01)) : tier("long", p * 2 + c * 8)) : tier("night", fixed(0.02))',
      },
      matches: ['token'],
    },
    {
      name: 'mixed pricing overriding a legacy request quota type',
      pricing: {
        quota_type: 1,
        billing_mode: 'tiered_expr',
        billing_expr:
          'len < 1000 ? tier("short", fixed(0.01)) : tier("long", p * 2 + c * 8)',
      },
      matches: ['token'],
    },
    {
      name: 'dynamic token pricing overriding a legacy request quota type',
      pricing: {
        quota_type: 1,
        billing_mode: 'tiered_expr',
        billing_expr: 'tier("base", p * 2 + c * 8)',
      },
      matches: ['token'],
    },
    {
      name: 'token pricing with fixed syntax only in its tier label',
      pricing: {
        billing_mode: 'tiered_expr',
        billing_expr: 'tier("fixed(0.01)", p * 2)',
      },
      matches: ['token'],
    },
    {
      name: 'task usage retaining its separate category',
      pricing: {
        billing_mode: 'tiered_expr',
        billing_expr: 'tier("base", u("seconds") * 0.4)',
        billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
      },
      matches: ['task'],
    },
    {
      name: 'a plugin model whose ordinary requests pay a token ratio',
      pricing: {
        billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
        ordinary_pricing: true,
        billing_plugin_variants: [
          {
            plugin_key: 'alpha',
            plugin_name: 'Alpha',
            billing_mode: 'tiered_expr',
            billing_expr: '',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          },
        ],
      },
      matches: ['token'],
    },
    {
      name: 'a plugin model without ordinary requests retaining the task category',
      pricing: {
        billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
        billing_plugin_variants: [
          {
            plugin_key: 'alpha',
            plugin_name: 'Alpha',
            billing_mode: 'tiered_expr',
            billing_expr: '',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          },
        ],
      },
      matches: ['task'],
    },
    {
      name: 'unparseable dynamic pricing retaining its legacy category',
      pricing: {
        quota_type: 1,
        billing_mode: 'tiered_expr',
        billing_expr: 'tier("request", fixed(',
      },
      matches: ['request'],
    },
  ])(
    'keeps filter results and sidebar counts consistent for $name',
    ({ pricing, matches }) => {
      const model: PricingModel = {
        id: 1,
        model_name: 'pricing-model',
        quota_type: 0,
        model_ratio: 1,
        completion_ratio: 1,
        enable_groups: ['default'],
        ...pricing,
      }
      const models = [model]
      render(<PricingSidebar {...toolbarProps()} models={models} />)

      for (const [quotaType, label] of [
        ['token', 'Token-based'],
        ['request', 'Per Request'],
        ['task', 'Task billing'],
      ]) {
        const included = matches.includes(quotaType)
        expect(filterByQuotaType(models, quotaType)).toEqual(
          included ? [model] : []
        )
        expect(
          screen.getByRole('button', {
            name: new RegExp(`^${label}\\s*${included ? 1 : 0}$`),
          })
        ).toBeVisible()
      }
      expect(filterByQuotaType(models, 'all')).toEqual([model])
      expect(
        screen.getByRole('button', { name: /^All Models\s*1$/ })
      ).toBeVisible()
    }
  )

  it('leaves padding around vendor counts and keeps shorter filters compact beside wrapped labels', async () => {
    const user = userEvent.setup()
    const props = toolbarProps()
    const longTag = 'LongUnbrokenModelTagThatWrapsAcrossSeveralLines'
    render(<PricingSidebar {...props} tags={[longTag, 'Short']} />)

    const selected = screen.getByRole('button', {
      name: 'All Groups',
      pressed: true,
    })
    const group = screen.getByRole('button', {
      name: 'premium x3',
      pressed: false,
    })
    const tag = screen.getByRole('button', { name: 'Short 0' })
    const vendors = screen.getByRole('button', {
      name: 'All Vendors 0',
      pressed: true,
    })
    expect(within(vendors).getByText('0')).toHaveClass('bg-primary', 'py-0.5')
    for (const chip of [selected, group, tag, vendors]) {
      expect(chip).toHaveClass('h-auto', 'min-h-7', 'py-1')
      expect(chip).not.toHaveClass('any-pointer-coarse:min-h-12')
    }
    expect(tag.parentElement).toHaveClass('flex-wrap', 'items-start')
    expect(screen.getByText(longTag)).toHaveClass(
      'wrap-anywhere',
      'whitespace-normal'
    )
    tag.focus()
    await user.keyboard('{Enter}')
    expect(props.onTagChange).toHaveBeenCalledWith('short')
  })

  it('counts each model once per filter and updates counts when the catalog changes', () => {
    const props = toolbarProps()
    const base: PricingModel = {
      id: 1,
      model_name: 'text-model',
      vendor_name: 'Vendor A',
      quota_type: 0,
      model_ratio: 1,
      completion_ratio: 1,
      enable_groups: ['default'],
      tags: 'Chat,chat',
      supported_endpoint_types: ['openai', 'openai'],
    }
    const models: PricingModel[] = [
      base,
      {
        ...base,
        id: 2,
        model_name: 'image-model',
        quota_type: 1,
        tags: 'chat,Image',
        supported_endpoint_types: ['image-generation'],
      },
      {
        ...base,
        id: 3,
        model_name: 'task-model',
        vendor_name: 'Vendor B',
        tags: 'Video',
        supported_endpoint_types: ['openai-video'],
        billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
      },
    ]
    const sidebarProps = {
      ...props,
      vendors: [
        { id: 1, name: 'Vendor A' },
        { id: 2, name: 'Vendor B' },
      ],
      tags: extractAllTags(models),
      tagFilter: 'chat',
    }
    const { rerender } = render(
      <PricingSidebar {...sidebarProps} models={models} />
    )

    expect(
      screen.getByRole('button', { name: /^All Vendors\s*3$/ })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: /^Vendor A\s*2$/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /^Vendor B\s*1$/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /^Chat\s*2$/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    const section = screen.getByRole('button', {
      name: 'Model Tags',
    }).parentElement
    if (!section) throw new Error('Missing model tags section')
    const tagSection = within(section)
    expect(
      tagSection.getByRole('button', { name: /^Image\s*1$/ })
    ).toBeVisible()
    expect(screen.queryByTitle('chat')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Chat\s*1$/ })).toBeVisible()
    expect(
      screen.getByRole('button', { name: /^Token-based\s*1$/ })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: /^Per Request\s*1$/ })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: /^Task billing\s*1$/ })
    ).toBeVisible()

    rerender(<PricingSidebar {...sidebarProps} models={[models[1]]} />)
    expect(
      screen.getByRole('button', { name: /^All Vendors\s*1$/ })
    ).toBeVisible()
    expect(screen.getByRole('button', { name: /^Vendor A\s*1$/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /^Vendor B\s*1$/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Chat\s*1$/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /^Chat\s*0$/ })).toBeVisible()
    expect(
      screen.getByRole('button', { name: /^Token-based\s*0$/ })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: /^Task billing\s*0$/ })
    ).toBeVisible()
  })

  it('changes the token unit and keeps the selected unit pressed when clicked again', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    const { rerender } = render(<PricingToolbar {...props} />)
    await user.click(screen.getByRole('button', { name: '/1K' }))
    expect(props.onTokenUnitChange).toHaveBeenCalledWith('K')
    rerender(<PricingToolbar {...props} tokenUnit='K' />)
    const selected = screen.getByRole('button', { name: '/1K' })
    const group = selected.closest('[data-slot=toggle-group]')
    expect(group).toHaveClass('rounded-control', '*:h-9', 'max-md:*:h-11')
    expect(group).not.toHaveClass('p-0.5')
    expect(group).not.toHaveClass('data-[size=sm]:rounded-md')
    expect(selected).toHaveClass('rounded-md')
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    await user.click(selected)
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    expect(props.onTokenUnitChange).toHaveBeenCalledTimes(1)
  })

  it('switches to table view with the keyboard and exposes the selected view', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    const { rerender } = render(<PricingToolbar {...props} />)
    const tableButton = screen.getByRole('button', { name: 'Table view' })
    tableButton.focus()
    await user.keyboard('{Enter}')
    expect(props.onViewModeChange).toHaveBeenCalledWith('table')
    rerender(<PricingToolbar {...props} viewMode='table' />)
    expect(tableButton).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Card view' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
  })

  it('places the view switch beside the mobile filter and reserves the remaining second row for sorting', () => {
    const matchMedia = window.matchMedia
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...matchMedia(query),
      matches: query === '(width < 40rem)',
    }))
    render(<PricingToolbar {...toolbarProps()} sortBy='recommended' />)
    const label = screen.getByText('Pinned recommendations')
    expect(label).toHaveClass('truncate')
    expect(label.closest('button')).toHaveClass(
      'min-w-0',
      'shrink',
      'max-md:h-11',
      'max-sm:grow'
    )
    const viewMode = screen.getByRole('group', { name: 'View mode' })
    expect(viewMode.parentElement).toContainElement(
      screen.getByRole('button', { name: 'Filter' })
    )
    expect(viewMode.parentElement).not.toContainElement(label)
    expect(label.closest('button')?.parentElement).toHaveClass('max-sm:w-full')
    expect(viewMode).toHaveClass('shrink-0')
    expect(screen.getByRole('button', { name: 'Filter' })).toHaveClass(
      'max-md:h-11'
    )
    expect(
      within(viewMode).getByRole('button', { name: 'Card view' })
    ).toHaveClass('max-md:size-11')
  })

  it('selects recommendation sorting from the shared dropdown', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    render(<PricingToolbar {...props} />)
    await user.click(screen.getByRole('button', { name: 'Sort: Sort by name' }))
    await user.click(
      screen.getByRole('menuitemradio', { name: 'Pinned recommendations' })
    )
    expect(props.onSortChange).toHaveBeenCalledWith('recommended')
  })

  it('opens mobile filters from the left, selects a group, and restores focus on close', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    const { rerender } = render(<PricingToolbar {...props} />)
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const dialog = await screen.findByRole('dialog', { name: 'Filter' })
    expect(dialog).toHaveAttribute('data-side', 'left')
    expect(dialog).toHaveClass('bg-popover', 'rounded-r-overlay')
    expect(dialog).not.toHaveClass('bg-background', 'shadow-none')
    expect(
      within(dialog).getAllByRole('heading', { name: 'Filter' })
    ).toHaveLength(1)
    expect(within(dialog).getByRole('button', { name: 'Reset' })).toBeDisabled()
    const premium = within(dialog).getByRole('button', { name: /premium/ })
    expect(premium).toHaveClass(
      'pointer-coarse:min-h-8',
      'pointer-coarse:before:-inset-y-1'
    )
    expect(premium.parentElement).toHaveClass('pointer-coarse:gap-y-2')
    await user.click(premium)
    expect(props.onGroupChange).toHaveBeenCalledWith('premium')
    rerender(
      <PricingToolbar
        {...props}
        groupFilter='premium'
        hasActiveFilters
        activeFilterCount={1}
      />
    )
    expect(
      within(dialog).getByRole('button', { name: /premium/ })
    ).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Reset' }))
    expect(props.onClearFilters).toHaveBeenCalledOnce()
    await user.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: /Filter/ })).toHaveFocus()
  })

  it('shows the updated count in the mobile filter drawer and returns to results without clearing filters', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    const { rerender } = render(<PricingToolbar {...props} />)
    const trigger = screen.getByRole('button', { name: 'Filter' })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', { name: 'Filter' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(dialog).getByRole('button', { name: 'View models 2' })
    ).toBeVisible()
    rerender(
      <PricingToolbar
        {...props}
        filteredCount={0}
        groupFilter='premium'
        hasActiveFilters
        activeFilterCount={1}
      />
    )
    const done = within(dialog).getByRole('button', { name: 'View models 0' })
    expect(done).toBeEnabled()
    await user.click(done)
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(props.onClearFilters).not.toHaveBeenCalled()
    expect(screen.getByText('/ 2')).toBeVisible()
  })
})
