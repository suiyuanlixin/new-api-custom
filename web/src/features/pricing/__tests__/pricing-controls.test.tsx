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
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'
import { Route as PricingRoute } from '@/routes/pricing'
import { Route as ModelDetailsRoute } from '@/routes/pricing/$modelId'
import { useAuthStore } from '@/stores/auth-store'

import { Pricing } from '..'
import { LoadingSkeleton } from '../components/loading-skeleton'
import { ModelDetails } from '../components/model-details'
import { PricingHeader } from '../components/pricing-header'
import { PricingSidebar } from '../components/pricing-sidebar'
import {
  PricingToolbar,
  type PricingToolbarProps,
} from '../components/pricing-toolbar'
import { usePricingData } from '../hooks/use-pricing-data'
import { extractAllTags, filterByQuotaType } from '../lib/filters'
import type { PricingModel } from '../types'

const queryClients: QueryClient[] = []

afterEach(() => {
  cleanup()
  queryClients.splice(0).forEach((client) => client.clear())
})

function toolbarProps(): PricingToolbarProps {
  return {
    filteredCount: 2,
    totalCount: 2,
    sortBy: 'name',
    tokenUnit: 'M',
    showRechargePrice: false,
    viewMode: 'card',
    quotaTypeFilter: 'all',
    endpointTypeFilter: 'all',
    vendorFilter: 'all',
    groupFilter: 'all',
    tagFilter: 'all',
    onSortChange: vi.fn(),
    onTokenUnitChange: vi.fn(),
    onRechargePriceChange: vi.fn(),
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
  it('drops stale models, order and personal ratios when the viewer changes during a refresh', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    queryClients.push(client)
    client.setQueryData(['status'], {})
    const { user: previous, setUser } = useAuthStore.getState().auth
    const reader = { id: 19, username: 'reader', role: 1, group: 'vip' }
    setUser(reader)
    const originalAdapter = api.defaults.adapter
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const started = vi.fn()
    let hold = false
    api.defaults.adapter = async (config) => {
      if (config.url !== '/api/pricing') {
        throw new Error(`Unexpected request: ${config.url}`)
      }
      const viewer = useAuthStore.getState().auth.user
      const name = viewer?.group === 'vip' ? 'vip-only' : 'public-model'
      let ratio = 1
      if (viewer?.group === 'vip') ratio = 0.5
      else if (viewer?.id !== reader.id) ratio = 0.8
      if (hold && name === 'vip-only') {
        started()
        await gate
      }
      const data = {
        success: true,
        data: [{ model_name: name }],
        vendors: [],
        group_ratio: { default: ratio },
        model_order: { recommended: [name] },
      }
      return { data, status: 200, statusText: 'OK', headers: {}, config }
    }
    const { result, unmount } = renderHook(() => usePricingData(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    })
    try {
      await waitFor(() =>
        expect(result.current.models[0]?.model_name).toBe('vip-only')
      )
      expect(result.current.groupRatio.default).toBe(0.5)
      hold = true
      const pending = result.current.refetch()
      await waitFor(() => expect(started).toHaveBeenCalled())
      act(() => setUser({ ...reader, group: 'default' }))
      expect(result.current.models).toEqual([])
      expect(result.current.modelOrder).toBeUndefined()
      expect(result.current.groupRatio).toEqual({})
      await waitFor(() =>
        expect(result.current.models[0]?.model_name).toBe('public-model')
      )
      release()
      await pending
      expect(result.current.modelOrder?.recommended).toEqual(['public-model'])
      expect(result.current.groupRatio.default).toBe(1)
      act(() => setUser({ ...reader, id: 20, group: 'default' }))
      await waitFor(() => expect(result.current.groupRatio.default).toBe(0.8))
    } finally {
      release()
      unmount()
      setUser(previous)
      api.defaults.adapter = originalAdapter
    }
  })

  it('keeps price, unit and sort controls at the same height as the view switch', () => {
    render(<PricingToolbar {...toolbarProps()} />)
    expect(screen.getByRole('group', { name: 'View mode' })).toHaveClass('h-8')
    for (const name of ['Standard', '/1M', 'Name', 'Filter']) {
      expect(screen.getByRole('button', { name })).toHaveClass('h-8')
    }
  })

  it.each(['card', 'table'] as const)(
    'opens the original side drawer from the %s view without leaving the catalog',
    async (view) => {
      vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Infinity } },
      })
      queryClients.push(client)
      client.setQueryData(['status'], {})
      client.setQueryData(['notice'], { success: true, data: '' })
      client.setQueryData(['rankings', 'week'], {
        success: true,
        data: { models: [] },
      })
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
      await user.type(await screen.findByRole('textbox'), 'provider/')
      await user.click(screen.getByRole('button', { name: '/1K' }))
      await user.click(screen.getByRole('button', { name: 'Recharge' }))
      const catalogHref = router.state.location.href
      if (view === 'card') {
        await user.click(screen.getByRole('button', { name: 'Details' }))
      } else {
        await user.click(within(screen.getByRole('table')).getByText(modelName))
      }

      const dialog = await screen.findByRole('dialog', { name: modelName })
      expect(dialog).toHaveAttribute('data-side', 'right')
      expect(dialog).toHaveClass(
        'sm:max-w-2xl',
        'lg:max-w-3xl',
        'xl:max-w-4xl',
        '2xl:max-w-5xl'
      )
      expect(
        within(dialog).getByRole('heading', { level: 1, name: modelName })
      ).toBeVisible()
      expect(within(dialog).getAllByRole('tab')).toHaveLength(2)
      expect(
        within(dialog).queryByRole('tab', { name: 'Performance' })
      ).not.toBeInTheDocument()
      expect(within(dialog).getByText('TPS')).toBeVisible()
      expect(router.state.location.href).toBe(catalogHref)
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
      await waitFor(() => {
        expect(
          screen.queryByRole('dialog', { name: modelName })
        ).not.toBeInTheDocument()
      })
      expect(
        await screen.findByRole('heading', { name: 'Model Square' })
      ).toBeVisible()
      expect(screen.getByRole('textbox')).toHaveValue('provider/')
      expect(screen.getByRole('button', { name: '/1K' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
      expect(screen.getByRole('button', { name: 'Recharge' })).toHaveAttribute(
        'aria-pressed',
        'true'
      )
    }
  )

  it('places loading card actions beside the title without reserving a footer row', () => {
    render(<LoadingSkeleton />)
    const loading = screen.getByRole('status', { name: 'Loading...' })
    const headers = loading.querySelectorAll('[data-slot=card-header]')
    expect(headers.length).toBeGreaterThan(0)
    for (const header of headers) {
      const actions = header.lastElementChild
      expect(actions).toHaveClass('flex', 'shrink-0', 'gap-2')
      expect(actions?.querySelectorAll('[data-slot=skeleton]')).toHaveLength(2)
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
    expect(header).toHaveClass('mb-4')
    expect(header?.className).not.toMatch(/\bpt-/)
    const card = header?.querySelector('[data-slot=card]')
    expect(card).toHaveClass('editorial-masthead')
    expect(card).not.toHaveClass('border', 'rounded-xl')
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
    expect(within(table).queryByText('No Models Found')).not.toBeInTheDocument()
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
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    await user.click(selected)
    expect(selected).toHaveAttribute('aria-pressed', 'true')
    expect(props.onTokenUnitChange).toHaveBeenCalledTimes(1)
  })

  it('changes the recharge display mode with an accessible selected state', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    const { rerender } = render(<PricingToolbar {...props} />)
    await user.click(screen.getByRole('button', { name: 'Recharge' }))
    expect(props.onRechargePriceChange).toHaveBeenCalledWith(true)
    rerender(<PricingToolbar {...props} showRechargePrice />)
    expect(screen.getByRole('button', { name: 'Recharge' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    expect(screen.getByRole('button', { name: 'Standard' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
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

  it('selects price sorting from the shared dropdown', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    render(<PricingToolbar {...props} />)
    await user.click(screen.getByRole('button', { name: 'Name' }))
    await user.click(
      screen.getByRole('menuitemradio', {
        name: 'Input Price: Low to High',
        checked: false,
      })
    )
    expect(props.onSortChange).toHaveBeenCalledWith('input-price-low')
  })

  it('lists the model order sorts above the name and price sorts', async () => {
    const props = { ...toolbarProps(), sortBy: 'recommended' as const }
    const user = userEvent.setup()
    render(<PricingToolbar {...props} />)
    await user.click(screen.getByRole('button', { name: 'Recommended' }))
    const [orderGroup, otherGroup] = within(
      await screen.findByRole('menu')
    ).getAllByRole('group')
    expect(
      within(orderGroup)
        .getAllByRole('menuitemradio')
        .map((item) => item.textContent)
    ).toEqual(['Recommended', 'Most requests', 'Most tokens'])
    expect(
      within(otherGroup).getAllByRole('menuitemradio')[0]
    ).toHaveTextContent('Name')
    await user.click(
      within(orderGroup).getByRole('menuitemradio', { name: 'Most requests' })
    )
    expect(props.onSortChange).toHaveBeenCalledWith('requests')
  })

  it('opens mobile filters from the left, selects a group, and restores focus on close', async () => {
    const props = toolbarProps()
    const user = userEvent.setup()
    const { rerender } = render(<PricingToolbar {...props} />)
    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const dialog = await screen.findByRole('dialog', { name: 'Filter' })
    expect(dialog).toHaveAttribute('data-side', 'left')
    expect(within(dialog).getByRole('button', { name: 'Reset' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: /premium/ }))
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
})
