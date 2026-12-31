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
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'
import { Route as PricingRoute } from '@/routes/pricing'
import { Route as DetailsRoute } from '@/routes/pricing/$modelId'
import { Route as CompareRoute } from '@/routes/pricing/compare'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { Pricing } from '..'
import { ModelCard } from '../components/model-card'
import { ModelComparison } from '../components/model-comparison'
import { ModelComparisonEstimator } from '../components/model-comparison-estimator'
import { ModelComparisonTable } from '../components/model-comparison-table'
import { ModelDetails } from '../components/model-details'
import {
  estimateComparisonCost,
  getComparisonPrices,
} from '../lib/comparison-pricing'
import type { ExtraTokenValues } from '../lib/tier-expr'
import type { PricingModel } from '../types'

const clients: QueryClient[] = []
const originalCurrency = useSystemConfigStore.getState().config.currency
const pointerCaptureDescriptor = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'setPointerCapture'
)

function model(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    id: 1,
    model_name: 'model-a',
    quota_type: 0,
    model_ratio: 1,
    completion_ratio: 3,
    enable_groups: ['default', 'premium'],
    group_ratio: { default: 1, premium: 3 },
    ...overrides,
  }
}

async function renderComparison(
  entry: string,
  models: PricingModel[] | null = [
    model(),
    model({ id: 2, model_name: 'model-b', model_ratio: 2 }),
  ]
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: 0 },
    },
  })
  clients.push(client)
  client.setQueryData(['status'], { price: 0.5, usd_exchange_rate: 1 })
  client.setQueryData(['notice'], { success: true, data: '' })
  client.setQueryData(['perf-metrics', 'model-a'], {
    success: true,
    data: { groups: [] },
  })
  if (models) {
    client.setQueryData(['pricing'], {
      success: true,
      data: models,
      vendors: [],
      group_ratio: { default: 1, premium: 3 },
      usable_group: {
        default: 'Standard access',
        premium: 'Priority access',
      },
      supported_endpoint: {},
      auto_groups: [],
    })
  }
  const root = createRootRoute()
  const pricing = createRoute({
    getParentRoute: () => root,
    path: '/pricing/',
    validateSearch: PricingRoute.options.validateSearch,
    component: Pricing,
  })
  const comparison = createRoute({
    getParentRoute: () => root,
    path: '/pricing/compare',
    validateSearch: CompareRoute.options.validateSearch,
    component: ModelComparison,
  })
  const details = createRoute({
    getParentRoute: () => root,
    path: '/pricing/$modelId/',
    validateSearch: DetailsRoute.options.validateSearch,
    component: ModelDetails,
  })
  const router = createRouter({
    routeTree: root.addChildren([pricing, comparison, details]),
    history: createMemoryHistory({ initialEntries: [entry] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )
  return router
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  useSystemConfigStore.getState().setConfig({
    currency: { ...DEFAULT_CURRENCY_CONFIG, quotaDisplayType: 'USD' },
  })
})

afterEach(() => {
  void i18next.changeLanguage('en')
  clients.splice(0).forEach((client) => client.clear())
  useSystemConfigStore.getState().setConfig({ currency: originalCurrency })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (pointerCaptureDescriptor) {
    Object.defineProperty(
      HTMLElement.prototype,
      'setPointerCapture',
      pointerCaptureDescriptor
    )
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture')
  }
})

const zeroExtras: ExtraTokenValues = {
  cacheReadTokens: 0,
  cacheCreateTokens: 0,
  cacheCreate1hTokens: 0,
  cacheCreate12hTokens: 0,
  imageTokens: 0,
  imageCacheTokens: 0,
  imageOutputTokens: 0,
  audioInputTokens: 0,
  audioOutputTokens: 0,
}

describe('model comparison', () => {
  it('keeps the model dropdown aligned to the trigger when neither vertical side fits the entire list', async () => {
    await renderComparison('/pricing/compare')
    const trigger = await screen.findByRole('combobox', { name: 'First model' })
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(32, 260, 480, 150)
    )
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
      1200
    )
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(
      760
    )
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(480)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(460)
    await userEvent.setup().click(trigger)
    const popup = screen
      .getByRole('option', { name: 'model-a' })
      .closest('[data-slot=popover-content]')
    await waitFor(() =>
      expect(
        popup?.parentElement?.style.getPropertyValue('--anchor-width')
      ).toBe('480px')
    )
    expect(popup).toHaveAttribute('data-side', 'bottom')
    expect(popup).toHaveAttribute('data-align', 'start')
    expect(popup).toHaveClass(
      'w-[var(--anchor-width)]',
      'max-h-(--available-height)'
    )
  })

  it.each([
    ['card', 'browser'],
    ['table', 'browser'],
    ['card', 'button'],
    ['table', 'button'],
  ] as const)(
    'restores %s filters and pagination after comparison via %s back',
    async (view, action) => {
      const user = userEvent.setup()
      const count = view === 'table' ? 11 : 21
      const entries = Array.from({ length: count }, (_, i) =>
        model({
          id: i + 1,
          model_name: i === count - 1 ? 'test-last' : `test-entry-${i}`,
        })
      )
      const router = await renderComparison(
        `/pricing/?view=${view}&group=premium${view === 'table' ? '&pageSize=10' : ''}`,
        entries
      )
      await user.type(await screen.findByRole('textbox'), 'test')
      await user.click(screen.getByRole('button', { name: /next page/i }))
      if (view === 'table') {
        const link = screen.getByRole('link', { name: 'Model comparison' })
        const href = new URL((link as HTMLAnchorElement).href)
        expect(href.searchParams.get('page')).toBe('2')
        expect(href.searchParams.get('pageSize')).toBe('10')
        expect(href.searchParams.get('search')).toBe('test')
        await user.click(link)
      } else {
        await user.click(screen.getByRole('button', { name: 'Compare model' }))
      }
      await screen.findByRole('heading', { name: 'Model comparison' })
      if (action === 'browser') {
        await act(async () => router.history.back())
      } else {
        await user.click(
          screen.getByRole('link', { name: 'Back to Model Square' })
        )
      }
      await screen.findByRole('heading', { name: 'Model Square' })
      expect(screen.getByRole('textbox')).toHaveValue('test')
      expect(screen.getByRole('button', { name: /next page/i })).toBeDisabled()
      expect(screen.getByText('test-last')).toBeVisible()
      expect(router.state.location.search).toMatchObject({
        page: 2,
        view,
        group: 'premium',
      })
    }
  )

  it('leaves modified clicks on the comparison link to the browser', async () => {
    const router = await renderComparison('/pricing/?search=model&view=table')
    const link = await screen.findByRole('link', { name: 'Model comparison' })
    let handled = false
    // Observe the event after React, then prevent jsdom from opening a new tab.
    document.addEventListener(
      'click',
      (event) => {
        handled = event.defaultPrevented
        event.preventDefault()
      },
      { once: true }
    )
    fireEvent.click(link, { ctrlKey: true })
    expect(handled).toBe(false)
    expect(router.state.location.pathname).toMatch(/^\/pricing\/?$/)
  })

  it('shows the last available table page for a stale deep link and after the catalog shrinks', async () => {
    const entries = Array.from({ length: 41 }, (_, i) =>
      model({ id: i + 1, model_name: `model-${String(i).padStart(2, '0')}` })
    )
    await renderComparison('/pricing?view=table&page=999', entries)
    const table = await screen.findByRole('table')
    expect(await within(table).findByText('model-40')).toBeVisible()
    const client = clients[0]
    await act(async () => {
      client.setQueryData(['pricing'], {
        ...client.getQueryData<object>(['pricing']),
        data: entries.slice(0, 21),
      })
    })
    expect(await within(table).findByText('model-20')).toBeVisible()
    expect(screen.getByRole('button', { name: /next page/i })).toBeDisabled()
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: /previous page/i }))
    expect(within(table).getByText('model-00')).toBeVisible()
  })

  it.each(['card', 'table'])(
    'restores the current %s page when returning from model details',
    async (view) => {
      const user = userEvent.setup()
      const entries = Array.from({ length: 21 }, (_, i) =>
        model({ id: i + 1, model_name: i === 20 ? 'model-a' : `example-${i}` })
      )
      await renderComparison(`/pricing/?view=${view}`, entries)
      await user.click(
        await screen.findByRole('button', { name: /next page/i })
      )
      if (view === 'card') {
        await user.click(screen.getByRole('button', { name: 'Details' }))
      } else {
        await user.click(within(screen.getByRole('table')).getByText('model-a'))
      }
      await user.click(await screen.findByRole('button', { name: 'Back' }))
      await screen.findByRole('heading', { name: 'Model Square' })
      expect(screen.getByRole('button', { name: /next page/i })).toBeDisabled()
      expect(screen.getByText('model-a')).toBeVisible()
    }
  )

  it('returns from a direct model link to the catalog with the linked filters', async () => {
    const user = userEvent.setup()
    const router = await renderComparison(
      '/pricing/model-a?search=model&view=table&group=premium&tokenUnit=K'
    )
    const heading = await screen.findByRole('heading', {
      name: 'model-a',
      level: 1,
    })
    expect(heading.closest('.rounded-hero')).toHaveClass(
      'bg-card',
      'shadow-panel'
    )
    expect(screen.getByRole('tablist').closest('.rounded-panel')).toHaveClass(
      'bg-card'
    )
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(
      await screen.findByRole('heading', { name: 'Model Square' })
    ).toBeVisible()
    expect(screen.getByRole('textbox')).toHaveValue('model')
    expect(screen.getByRole('table')).toBeVisible()
    expect(router.state.location.search).toMatchObject({
      group: 'premium',
      tokenUnit: 'K',
    })
  })

  it('returns from full model details to both comparison selections and their groups', async () => {
    const user = userEvent.setup()
    const router = await renderComparison(
      '/pricing/compare?first=model-a&second=model-b&firstGroup=premium&secondGroup=default&tokenUnit=K'
    )
    await user.click(
      await screen.findByRole('link', { name: 'Details: model-a' })
    )
    expect(
      await screen.findByRole('heading', { name: 'model-a', level: 1 })
    ).toBeVisible()
    expect(router.state.location.search).toMatchObject({
      group: 'premium',
      tokenUnit: 'K',
    })
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(
      await screen.findByRole('heading', { name: 'Model comparison' })
    ).toBeVisible()
    expect(router.state.location.search).toMatchObject({
      first: 'model-a',
      second: 'model-b',
      firstGroup: 'premium',
      secondGroup: 'default',
      tokenUnit: 'K',
    })
  })

  it('uses borderless headers and matching responsive padding for all three sections', async () => {
    await renderComparison('/pricing/compare?first=model-a&second=model-b')
    const main = await screen.findByRole('main')
    expect(main).toHaveAttribute('id', 'content')
    expect(main).toHaveAttribute('tabindex', '-1')
    expect(
      within(main).getByRole('heading', { name: 'Model comparison' })
    ).toBeVisible()
    for (const title of [
      'Model selection',
      'Price comparison',
      'Token estimator',
    ]) {
      const label = await screen.findByText(title, { exact: true })
      const header = label.closest('[data-slot=card-header]')
      const card = label.closest('[data-slot=card]')
      expect(header).toHaveClass('px-4', 'pt-4', 'sm:px-5', 'sm:pt-5')
      expect(header).not.toHaveClass('border-b')
      expect(header?.parentElement).toBe(card)
      expect(header).not.toHaveClass('mx-3', 'mx-4', 'mx-5')
      expect(card).toHaveClass('gap-0', 'py-0', 'rounded-panel', 'shadow-panel')
      expect(card?.closest('main')).toHaveClass('space-y-3', 'md:space-y-4')
      expect(card).toHaveAttribute('data-card-hover', 'false')
      expect(
        card?.querySelector(':scope > [data-slot=card-content]')
      ).toHaveClass('p-4', 'sm:p-5')
      expect(label.closest('[data-slot=card-title]')).toHaveClass(
        'text-lg',
        'sm:text-xl'
      )
      expect(header?.querySelector('[data-slot=card-description]')).toHaveClass(
        'text-xs',
        'sm:text-sm'
      )
    }
  })
  it('opens comparison from the catalog header without choosing a model and preserves filters', async () => {
    const router = await renderComparison('/pricing/?group=premium&tokenUnit=K')
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('link', { name: 'Model comparison' })
    )
    expect(
      await screen.findByRole('heading', { name: 'Model comparison' })
    ).toBeVisible()
    expect(router.state.location.search).toMatchObject({
      group: 'premium',
      tokenUnit: 'K',
    })
    expect(router.state.location.search.first).toBeUndefined()
  })

  it('shows the server group descriptions in the trigger and group options', async () => {
    await renderComparison('/pricing/compare?first=model-a&firstGroup=premium')
    const trigger = await screen.findByRole('combobox', {
      name: 'First model group',
    })
    expect(trigger).toHaveTextContent('Priority access')
    await userEvent.setup().click(trigger)
    expect(screen.getByRole('option', { name: 'default' })).toHaveTextContent(
      'Standard access'
    )
    expect(screen.getByRole('option', { name: 'premium' })).toHaveTextContent(
      'Priority access'
    )
    const popup = screen
      .getByRole('option', { name: 'default' })
      .closest('[data-slot=popover-content]')
    expect(popup).toHaveClass('rounded-lg')
  })

  it('keeps the selected card at natural height and uses matching icon dimensions in the catalog and selection', async () => {
    render(<ModelCard model={model({ icon: 'Sub2API' })} />)
    const catalogIcon = document.querySelector('[data-model-icon]')
    await renderComparison('/pricing/compare?first=model-a', [
      model({ icon: 'Sub2API' }),
      model({ id: 2, model_name: 'model-b' }),
    ])
    const trigger = await screen.findByRole('combobox', { name: 'First model' })
    expect(trigger).not.toHaveClass('min-h-48')
    expect(trigger).toHaveClass('h-auto', 'rounded-tile', 'bg-muted')
    const emptyTrigger = screen.getByRole('combobox', { name: 'Second model' })
    expect(emptyTrigger).toHaveClass('h-auto', 'rounded-tile', 'bg-muted')
    expect(emptyTrigger).not.toHaveClass('min-h-48')
    expect(
      within(emptyTrigger).getByText('Choose a model').parentElement
    ).not.toHaveClass('min-h-48')
    const selectedIcon = trigger.querySelector('[data-model-icon]')
    expect(catalogIcon).toHaveClass('size-10', '[&_svg]:size-7!')
    expect(selectedIcon).toHaveClass('size-10', '[&_svg]:size-7!')
    await userEvent.setup().click(trigger)
    const option = screen.getByRole('option', { name: 'model-a' })
    expect(option.querySelector('[data-model-icon]')).toHaveClass(
      'size-10',
      '[&_svg]:size-7!'
    )
    expect(option).toHaveClass('rounded-tile', 'bg-muted')
    expect(option).not.toHaveClass('border')
    expect(trigger.querySelector('[data-slot=card]')).toHaveClass(
      'rounded-tile'
    )
    expect(option.querySelector('[data-slot=card]')).toHaveClass('rounded-tile')
    expect(option.closest('[data-slot=command-list]')).toHaveClass('px-0')
    expect(option.closest('[data-slot=command-group]')).toHaveClass('px-1')
  })
  it('uses matching section titles, full-width stacked group and card selectors, and one clear action', async () => {
    const router = await renderComparison(
      '/pricing/compare?first=model-a&second=model-b&firstGroup=premium'
    )
    const title = await screen.findByRole('heading', {
      name: 'Model comparison',
    })
    expect(title.closest('header')).toHaveClass('mb-3', 'md:mb-4')
    expect(
      screen.queryByRole('heading', { name: 'First model' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Second model' })
    ).not.toBeInTheDocument()
    const section = screen.getByRole('region', { name: 'Model selection' })
    expect(
      within(section)
        .getByRole('heading', { name: 'Model selection' })
        .closest('[data-slot=card-title]')
    ).toHaveClass('text-lg', 'sm:text-xl', 'font-semibold')
    expect(
      within(section)
        .getAllByRole('combobox')
        .map((control) => control.getAttribute('aria-label'))
    ).toEqual([
      'First model group',
      'First model',
      'Second model group',
      'Second model',
    ])
    const trigger = screen.getByRole('combobox', { name: 'First model' })
    expect(
      within(trigger).getByRole('heading', { name: 'model-a' })
    ).toBeVisible()
    expect(trigger.querySelector('[data-slot=card]')).toHaveAttribute(
      'data-card-hover',
      'false'
    )
    expect(trigger.querySelector('[data-slot=card]')?.parentElement).toBe(
      trigger
    )
    expect(
      trigger.querySelector(
        '[data-slot=card-header] svg.lucide-chevrons-up-down'
      )
    ).not.toBeNull()
    expect(within(trigger).queryByRole('button')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Swap models' })
    ).not.toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Clear selection' })
    ).toHaveLength(1)
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Clear selection' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('table', { name: 'Model price comparison' })
      ).not.toBeInTheDocument()
    )
    expect(router.state.location.search.first).toBeUndefined()
    expect(router.state.location.search.second).toBeUndefined()
    expect(
      screen.getByRole('button', { name: 'Clear selection' })
    ).toBeDisabled()
  })

  it('filters model cards by the group selected first and supports searching and keyboard selection', async () => {
    const user = userEvent.setup()
    await renderComparison('/pricing/compare', [
      model({ enable_groups: ['default'] }),
      model({
        id: 2,
        model_name: 'premium-model',
        vendor_name: 'Example',
        enable_groups: ['premium'],
        description: 'Premium description',
        tags: 'tag',
        supported_endpoint_types: ['openai'],
      }),
    ])
    await user.click(
      await screen.findByRole('combobox', { name: 'First model group' })
    )
    await user.click(screen.getByRole('option', { name: 'premium' }))
    await user.click(screen.getByRole('combobox', { name: 'First model' }))
    const option = await screen.findByRole('option', { name: 'premium-model' })
    expect(
      screen.queryByRole('option', { name: 'model-a' })
    ).not.toBeInTheDocument()
    expect(option).toHaveClass(
      'p-0',
      'rounded-tile',
      'bg-muted',
      '[&>svg]:hidden'
    )
    expect(
      within(option).getByRole('heading', { name: 'premium-model' })
    ).toBeVisible()
    expect(within(option).getByText('Premium description')).toBeVisible()
    expect(within(option).getByText('$6')).toBeVisible()
    expect(option.querySelector('[data-slot=card]')).toHaveAttribute(
      'data-card-hover',
      'false'
    )
    expect(within(option).queryByRole('button')).not.toBeInTheDocument()
    expect(within(option).queryByText('Groups')).not.toBeInTheDocument()
    expect(within(option).queryByText('Endpoints')).not.toBeInTheDocument()
    expect(within(option).queryByText('Tags')).not.toBeInTheDocument()
    expect(screen.getByText('Other Models')).toHaveClass(
      'text-sm',
      'font-semibold'
    )
    await user.type(screen.getByPlaceholderText('Search models...'), 'missing')
    expect(await screen.findByText('No model found.')).toBeVisible()
    await user.clear(screen.getByPlaceholderText('Search models...'))
    await user.keyboard('{ArrowDown}{Enter}')
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'First model' })
      ).toHaveTextContent('premium-model')
    )
    expect(
      screen.getByRole('combobox', { name: 'First model' })
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('puts supporting groups first and clears only the affected model when an unsupported group is selected', async () => {
    const user = userEvent.setup()
    const router = await renderComparison(
      '/pricing/compare?first=model-a&second=model-b',
      [
        model({ enable_groups: ['premium'] }),
        model({ id: 2, model_name: 'model-b', enable_groups: ['default'] }),
        model({
          id: 3,
          model_name: 'default-model',
          enable_groups: ['default'],
        }),
      ]
    )
    await user.click(
      await screen.findByRole('combobox', { name: 'First model group' })
    )
    expect(
      screen
        .getAllByRole('option')
        .map((option) => option.getAttribute('aria-label'))
    ).toEqual(['All Groups', 'premium', 'default'])
    expect(screen.getByRole('separator')).toBeVisible()
    await user.type(screen.getByPlaceholderText('Search...'), 'Standard')
    expect(screen.getByRole('option', { name: 'default' })).toBeVisible()
    expect(
      screen.queryByRole('option', { name: 'premium' })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
    await user.clear(screen.getByPlaceholderText('Search...'))
    await user.click(screen.getByRole('option', { name: 'premium' }))
    expect(router.state.location.search.first).toBe('model-a')
    await user.click(
      screen.getByRole('combobox', { name: 'First model group' })
    )
    await user.click(screen.getByRole('option', { name: 'default' }))
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        firstGroup: 'default',
        second: 'model-b',
      })
    )
    expect(router.state.location.search.first).toBeUndefined()
    expect(
      screen.getByRole('combobox', { name: 'First model' })
    ).toHaveTextContent('Choose a model')
    expect(
      screen.getByRole('combobox', { name: 'First model group' })
    ).toHaveTextContent('default')
    await user.click(
      screen.getByRole('combobox', { name: 'First model group' })
    )
    expect(
      screen
        .getAllByRole('option')
        .map((option) => option.getAttribute('aria-label'))
    ).toEqual(['All Groups', 'default', 'premium'])
    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('combobox', { name: 'First model' }))
    expect(screen.getByRole('option', { name: 'default-model' })).toBeVisible()
    expect(
      screen.queryByRole('option', { name: 'model-a' })
    ).not.toBeInTheDocument()
  })

  it('uses a searchable mobile drawer with card options and restores focus after choosing', async () => {
    Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
      configurable: true,
      value: vi.fn(),
    })
    vi.stubGlobal('innerWidth', 390)
    const user = userEvent.setup()
    await renderComparison('/pricing/compare?first=model-a&firstGroup=premium')
    const group = await screen.findByRole('combobox', {
      name: 'First model group',
    })
    const multiplier = within(group).getByText('3x')
    expect(multiplier).toBeVisible()
    expect(multiplier.closest('[data-slot=group-ratio]')).toHaveClass(
      'shrink-0'
    )
    const second = await screen.findByRole('combobox', { name: 'Second model' })
    await user.click(second)
    const drawer = await screen.findByRole('dialog', { name: 'Select Model' })
    await user.type(
      within(drawer).getByPlaceholderText('Search models...'),
      'model-b'
    )
    expect(
      within(drawer).queryByRole('option', { name: 'model-a' })
    ).not.toBeInTheDocument()
    await user.click(within(drawer).getByRole('option', { name: 'model-b' }))
    expect(
      await screen.findByRole('table', { name: 'Model price comparison' })
    ).toBeVisible()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(second).toHaveAttribute('aria-expanded', 'false')
    expect(second).toHaveTextContent('model-b')
    expect(second).toHaveFocus()
  })

  it('carries catalog settings into selection, price rows and the shared estimator', async () => {
    const user = userEvent.setup()
    const router = await renderComparison(
      '/pricing/?group=premium&tokenUnit=K&rechargePrice=true'
    )
    await user.click(
      (await screen.findAllByRole('button', { name: 'Compare model' }))[0]
    )
    expect(
      await screen.findByRole('heading', { name: 'Model comparison' })
    ).toBeVisible()
    expect(router.state.location.search).toMatchObject({
      first: 'model-a',
      group: 'premium',
      tokenUnit: 'K',
    })
    await user.click(screen.getByRole('combobox', { name: 'Second model' }))
    await user.type(screen.getByPlaceholderText('Search models...'), 'model-b')
    await user.keyboard('{ArrowDown}{Enter}')
    const table = await screen.findByRole('table', {
      name: 'Model price comparison',
    })
    const input = within(table).getByRole('row', { name: /^Input / })
    expect(input).toHaveTextContent('$0.006')
    expect(input).toHaveTextContent('$0.012')
    expect(within(input).getByText('Lower by 50%')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '/1M' }))
    await waitFor(() => expect(input).toHaveTextContent('$6'))
    await user.click(screen.getByRole('link', { name: 'Back to Model Square' }))
    expect(
      await screen.findByRole('heading', { name: 'Model Square' })
    ).toBeVisible()
    expect(router.state.location.search).toMatchObject({
      group: 'premium',
      tokenUnit: 'M',
    })
  })

  it('restores independent groups from the URL and changes only one price column', async () => {
    const user = userEvent.setup()
    await renderComparison(
      '/pricing/compare?first=model-a&second=model-b&firstGroup=premium&secondGroup=default'
    )
    const row = await screen.findByRole('row', { name: /^Input / })
    const cells = within(row).getAllByRole('cell')
    expect(cells[1]).toHaveTextContent('$6')
    expect(cells[2]).toHaveTextContent('$4')
    await user.click(
      screen.getByRole('combobox', { name: 'Second model group' })
    )
    await user.click(screen.getByRole('option', { name: 'premium' }))
    await waitFor(() => expect(cells[2]).toHaveTextContent('$12'))
    expect(cells[1]).toHaveTextContent('$6')
  })

  it.each([
    ['no models', [], '/pricing/compare', 'No models available'],
    [
      'one model',
      [model()],
      '/pricing/compare?first=model-a',
      'At least two models are needed for comparison.',
    ],
    [
      'an unavailable model',
      [model(), model({ id: 2, model_name: 'model-b' })],
      '/pricing/compare?first=removed&second=model-b',
      'This model is no longer available. Choose another model.',
    ],
    [
      'the same model twice',
      [model(), model({ id: 2, model_name: 'model-b' })],
      '/pricing/compare?first=model-a&second=model-a',
      'Choose two models to compare',
    ],
  ] as const)(
    'shows an actionable state for %s',
    async (_, models, entry, message) => {
      await renderComparison(entry, [...models])
      expect(await screen.findByText(message)).toBeVisible()
      expect(
        screen.queryByRole('table', { name: 'Model price comparison' })
      ).not.toBeInTheDocument()
      if (models.length === 1) {
        expect(
          screen.getByText(message).closest('[data-slot=empty]')
        ).toHaveClass('rounded-tile', 'bg-muted', 'min-h-40')
        expect(
          screen.getByRole('combobox', { name: 'Second model' })
        ).toHaveAttribute('aria-disabled', 'true')
      }
      if (entry.includes('removed')) {
        expect(
          screen.getByRole('combobox', { name: 'First model' })
        ).toHaveAttribute('aria-invalid', 'true')
      }
    }
  )

  it('shows loading, then a retry action on request failure, and recovers', async () => {
    let rejectPricing!: (reason: Error) => void
    const request = vi.spyOn(api, 'get').mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectPricing = reject
        })
    )
    await renderComparison('/pricing/compare', null)
    expect(await screen.findByText('Loading...')).toBeVisible()
    rejectPricing(new Error('unavailable'))
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeVisible()
    request.mockResolvedValueOnce({
      data: { success: true, data: [], vendors: [] },
    })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No models available')).toBeVisible()
  })
})

describe('comparison price items', () => {
  it('annotates prices with both matching and excluded time periods', () => {
    render(
      <ModelComparisonTable
        models={[
          model({
            billing_mode: 'tiered_expr',
            billing_expr:
              'hour("Asia/Shanghai") >= 9 && hour("Asia/Shanghai") < 18 ? tier("day", p * 1.3 + c * 5.2) : tier("night", p * 0.65 + c * 2.6)',
          }),
          model({ id: 2, model_name: 'model-b' }),
        ]}
        options={{}}
      />
    )
    const input = screen.getByRole('row', { name: /^Input / })
    const day = within(input).getByText('$1.3').parentElement
    const night = within(input).getByText('$0.65').parentElement
    expect(day).toHaveTextContent('09:00–18:00')
    expect(day).toHaveTextContent('Asia/Shanghai')
    expect(night).toHaveTextContent('Outside these times')
    expect(night).toHaveTextContent('Asia/Shanghai')
  })
  it('shows each context tier beside its own price including the fallback context', () => {
    render(
      <ModelComparisonTable
        models={[
          model({
            billing_mode: 'tiered_expr',
            billing_expr:
              'len > 200000 ? tier("long", p * 1.3 + c * 5.2) : tier("short", p * 0.65 + c * 2.6)',
          }),
          model({ id: 2, model_name: 'model-b' }),
        ]}
        options={{}}
      />
    )
    const input = screen.getByRole('row', { name: /^Input / })
    expect(within(input).queryByText('$0.65 – $1.3')).not.toBeInTheDocument()
    expect(within(input).getByText('$1.3').parentElement).toHaveTextContent(
      'Full input length > 200,000'
    )
    expect(within(input).getByText('$0.65').parentElement).toHaveTextContent(
      'Full input length <= 200,000'
    )
    for (const amount of ['$1.3', '$0.65']) {
      expect(within(input).getByText(amount).parentElement).toHaveClass(
        'bg-muted',
        'rounded-tile',
        'p-3'
      )
    }
  })

  it('shows task enum conditions and request multipliers with their prices', () => {
    render(
      <ModelComparisonTable
        models={[
          model({
            billing_mode: 'tiered_expr',
            billing_expr:
              'u("mode") == "pro" ? tier("pro", u("seconds") * 0.8) : tier("std", u("seconds") * 0.4)',
            billing_usage_schema: {
              mode: { enum: ['std', 'pro'] },
              seconds: { type: 'number', unit: 'second' },
            },
          }),
          model({
            id: 2,
            model_name: 'model-b',
            billing_mode: 'tiered_expr',
            billing_expr:
              '(tier("base", p * 2 + c * 6)) * (param("fast") == true ? 2 : 1)',
          }),
        ]}
        options={{}}
      />
    )
    expect(screen.getByText('$0.8').parentElement).toHaveTextContent(
      'mode: pro'
    )
    expect(screen.getByText('$0.4').parentElement).toHaveTextContent(
      'mode: std'
    )
    expect(screen.getAllByText(/param\("fast"\) == true.*× 2/)).toHaveLength(2)
  })
  it('keeps five-minute and thirty-minute cache writes in separate comparison rows', () => {
    render(
      <ModelComparisonTable
        models={[
          model({
            billing_mode: 'tiered_expr',
            billing_expr: 'tier("base", p * 2 + c * 6 + cc * 2.5 + cc1h * 4)',
          }),
          model({
            id: 2,
            model_name: 'model-b',
            billing_mode: 'tiered_expr',
            billing_expr: 'tier("base", p * 2 + c * 6 + cc * 3 + cc12h * 6)',
          }),
        ]}
        options={{}}
      />
    )
    const fiveMinutes = screen.getByRole('row', {
      name: /^Cache Write \(5m\) /,
    })
    const thirtyMinutes = screen.getByRole('row', {
      name: /^Cache Write \(30m\) /,
    })
    expect(fiveMinutes).toHaveTextContent('$2.5')
    expect(thirtyMinutes).toHaveTextContent('$3')
    expect(
      within(fiveMinutes).queryByText('Lower price')
    ).not.toBeInTheDocument()
    expect(
      within(thirtyMinutes).queryByText('Lower price')
    ).not.toBeInTheDocument()
  })
  it('never falls back to legacy ratios when expression pricing is unconfigured', () => {
    expect(
      getComparisonPrices(
        model({ billing_mode: 'tiered_expr', billing_expr: '' }),
        {}
      )
    ).toEqual({ entries: [], notice: 'Not configured' })
  })
  it.each(['zhCN', 'zhTW', 'en', 'fr', 'ja', 'ru', 'vi', 'invalid_locale'])(
    'formats the price difference safely in interface language %s',
    async (language) => {
      await act(async () => {
        await i18next.changeLanguage(language)
      })
      render(
        <ModelComparisonTable
          models={[
            model(),
            model({ id: 2, model_name: 'model-b', model_ratio: 3 }),
          ]}
          options={{}}
        />
      )
      const row = screen.getByRole('row', { name: /^Input / })
      expect(row).toHaveTextContent(/Lower by 66[.,]67%/)
      await act(async () => {
        await i18next.changeLanguage('en')
      })
      expect(row).toHaveTextContent('Lower by 66.67%')
    }
  )

  it('keeps equal-priced cache reads and legacy cache TTLs visible and formats task token prices in the selected token unit', () => {
    expect(
      getComparisonPrices(
        model({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", p * 2 + c * 6 + cr * 2)',
        }),
        {}
      ).entries.some((entry) => entry.label === 'Cache Read')
    ).toBe(true)
    expect(
      getComparisonPrices(
        model({ model_name: 'claude-model', create_cache_ratio: 1.25 }),
        {}
      ).entries.find((entry) => entry.label === 'Cache Write (1h)')
    ).toMatchObject({ min: 4, formatted: '$4' })
    expect(
      getComparisonPrices(
        model({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", u("tokens") * 70 / 1000000)',
          billing_usage_schema: { tokens: { type: 'number', unit: 'token' } },
        }),
        { tokenUnit: 'K' }
      ).entries[0]
    ).toMatchObject({ min: 0.07, formatted: '$0.07', unit: '1K tokens' })
  })

  it('includes every provider variant and refuses to rank partial provider prices as a definite cheaper option', () => {
    const result = getComparisonPrices(
      model({
        billing_plugin_variants: [
          {
            plugin_key: 'a',
            plugin_name: 'A',
            billing_expr: 'tier("base", u("seconds") * 0.4)',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          },
          {
            plugin_key: 'b',
            plugin_name: 'B',
            billing_expr: 'tier("base", u("seconds") * 0.8)',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          },
          {
            plugin_key: 'c',
            plugin_name: 'C',
            billing_expr: '',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          },
        ],
      }),
      {}
    )
    expect(result.entries[0]).toMatchObject({
      min: 0.4,
      max: 0.8,
      formatted: '$0.4 – $0.8',
      comparable: false,
    })
    expect(result.notice).toBe('Not configured for some providers')
  })

  it('aligns dynamic and legacy input, output and every configured cache item without endpoints or a pricing catch-all row', () => {
    const dynamic = model({
      billing_mode: 'tiered_expr',
      billing_expr:
        'tier("base", p * 2 + c * 6 + cr * 0 + cc * 2.5 + cc1h * 4 + cc12h * 5 + img_cr * 0.2 + img_o * 10)',
    })
    render(
      <ModelComparisonTable
        models={[
          dynamic,
          model({
            id: 2,
            model_name: 'model-b',
            model_ratio: 2,
            cache_ratio: 0.5,
            create_cache_ratio: 1.25,
          }),
        ]}
        options={{}}
      />
    )
    for (const name of [
      'Input',
      'Output',
      'Cache Read',
      'Cache Write',
      'Cache Write (Claude 1h)',
      'Cache Write (GPT 12h)',
      'Image Cache',
      'Image Out',
    ]) {
      expect(
        screen.getByRole('row', {
          name: new RegExp(`^${name.replaceAll(/[()]/g, '\\$&')} /`),
        })
      ).toBeVisible()
    }
    expect(
      screen.queryByRole('row', { name: /^Pricing / })
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Endpoints')).not.toBeInTheDocument()
    const cache = screen.getByRole('row', { name: /^Cache Read / })
    expect(cache).toHaveTextContent('$0')
    expect(within(cache).getByText('Lower by 100%')).toBeVisible()
    const table = screen.getByRole('table', { name: 'Model price comparison' })
    expect(table).toHaveClass('[&_td]:py-5', '[&_td]:px-5')
    expect(table.parentElement).toHaveClass('overflow-x-auto')
  })

  it('includes fields configured only in later tiers and shows ranges without claiming a cheaper conditional price', () => {
    const prices = getComparisonPrices(
      model({
        billing_mode: 'tiered_expr',
        billing_expr:
          'len > 100 ? tier("long", p * 8 + c * 12 + cc1h * 6) : tier("short", p * 2 + c * 4)',
      }),
      {}
    )
    expect(
      prices.entries.find((entry) => entry.label === 'Input')
    ).toMatchObject({ min: 2, max: 8, comparable: false })
    expect(
      prices.entries.some((entry) => entry.label === 'Cache Write (1h)')
    ).toBe(true)
  })

  it('separates task quantity units from token or per-request prices and never invents unconfigured prices', () => {
    render(
      <ModelComparisonTable
        models={[
          model({
            billing_mode: 'tiered_expr',
            billing_expr: 'tier("base", u("seconds") * 0.4)',
            billing_usage_schema: {
              seconds: {
                type: 'number',
                unit: 'second',
                description: { en: 'Video generation unit price' },
              },
            },
          }),
          model({
            id: 2,
            model_name: 'unconfigured',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          }),
        ]}
        options={{ tokenUnit: 'K' }}
      />
    )
    const row = screen.getByRole('row', {
      name: /^Video generation unit price /,
    })
    expect(row).toHaveTextContent('$0.4')
    expect(row).toHaveTextContent('/ second')
    expect(row).toHaveTextContent('Not configured')
    expect(screen.queryByText('Lower price')).not.toBeInTheDocument()
  })

  it('keeps token and per-request prices in separate rows', () => {
    render(
      <ModelComparisonTable
        models={[
          model(),
          model({
            id: 2,
            model_name: 'request-model',
            quota_type: 1,
            model_price: 0.01,
          }),
        ]}
        options={{}}
      />
    )
    expect(screen.queryByText('Lower price')).not.toBeInTheDocument()
    expect(
      screen.getByRole('row', { name: /^Per-request / })
    ).toHaveTextContent('$0.01')
  })

  it('marks unavailable groups and preserves long model names in the header', () => {
    const name = `provider/${'long-model-name-'.repeat(10)}`
    render(
      <ModelComparisonTable
        models={[
          model(),
          model({ id: 2, model_name: name, enable_groups: ['default'] }),
        ]}
        options={{ selectedGroup: 'premium' }}
      />
    )
    expect(screen.getByRole('row', { name: /^Input / })).toHaveTextContent(
      'Unavailable in this group'
    )
    expect(
      screen.getByRole('columnheader', { name: new RegExp(name) })
    ).toHaveTextContent(name)
  })
})

describe('shared token estimator', () => {
  it.each([
    ['cacheCreate1hTokens', 0.0032],
    ['cacheCreate12hTokens', 0.004],
  ] as const)(
    'bills %s at the long-cache fallback when neither cache price is explicit',
    (field, expected) => {
      const result = estimateComparisonCost(
        model({
          billing_mode: 'tiered_expr',
          billing_expr: 'tier("base", p * 2 + c * 6)',
        }),
        0,
        0,
        { ...zeroExtras, [field]: 1000 },
        {}
      )
      expect(result.cost).toBeCloseTo(expected, 10)
    }
  )
  it('keeps entered cache quantities visible after switching to models without separate cache prices', () => {
    const { rerender } = render(
      <ModelComparisonEstimator
        models={[
          model({ cache_ratio: 0.1 }),
          model({ id: 2, model_name: 'model-b' }),
        ]}
        selectedGroups={['default', 'default']}
        options={{}}
      />
    )
    fireEvent.change(screen.getByLabelText('Cache Read'), {
      target: { value: '1000' },
    })
    rerender(
      <ModelComparisonEstimator
        models={[model(), model({ id: 2, model_name: 'model-b' })]}
        selectedGroups={['default', 'default']}
        options={{}}
      />
    )
    expect(screen.getByLabelText('Cache Read')).toHaveValue(1000)
    const results = screen.getByLabelText('Estimated cost comparison')
    expect(
      within(results).getByRole('region', { name: 'model-a' })
    ).toHaveTextContent('$0.01')
  })
  it('estimates both model costs from shared inputs, highlights savings and changes both results when usage changes', async () => {
    render(
      <ModelComparisonEstimator
        models={[
          model(),
          model({ id: 2, model_name: 'model-b', model_ratio: 2 }),
        ]}
        selectedGroups={['default', 'default']}
        options={{}}
      />
    )
    const results = screen.getByLabelText('Estimated cost comparison')
    expect(
      within(results).getByRole('region', { name: 'model-a' })
    ).toHaveTextContent('$0.008')
    expect(
      within(results).getByRole('region', { name: 'model-b' })
    ).toHaveTextContent('$0.016')
    expect(within(results).getByText('Save $0.008 (50%)')).toBeVisible()
    fireEvent.change(screen.getByLabelText('Input tokens'), {
      target: { value: '2000' },
    })
    expect(
      within(results).getByRole('region', { name: 'model-a' })
    ).toHaveTextContent('$0.01')
    expect(
      within(results).getByRole('region', { name: 'model-b' })
    ).toHaveTextContent('$0.02')
    fireEvent.change(screen.getByLabelText('Input tokens'), {
      target: { value: '-1' },
    })
    expect(
      within(results).getAllByText(
        'Enter valid token counts between 0 and 2147483647.'
      )
    ).toHaveLength(2)
  })

  it('uses tier evaluation, cache TTLs, full length, group ratios and recharge conversion exactly once', () => {
    const priced = model({
      billing_mode: 'tiered_expr',
      billing_expr:
        'len > 1000 ? tier("long", p * 4 + c * 12 + cr * 0.2 + cc * 5 + cc1h * 8) : tier("short", p * 2 + c * 6 + cr * 0.1 + cc * 2.5 + cc1h * 4)',
    })
    const result = estimateComparisonCost(
      priced,
      500,
      100,
      { ...zeroExtras, cacheReadTokens: 500, cacheCreate1hTokens: 100 },
      {
        selectedGroup: 'premium',
        showRechargePrice: true,
        priceRate: 0.5,
        usdExchangeRate: 1,
      }
    )
    expect(result.tier).toBe('long')
    expect(result.cost).toBeCloseTo(0.00615, 10)
    expect(
      estimateComparisonCost(priced, 500, 100, zeroExtras, {}, undefined, 2000)
    ).toMatchObject({ tier: 'long', cost: 0.0032 })
  })

  it('uses the same cached usage fairly when one model lacks separate cache pricing', () => {
    const cached = model({
      billing_mode: 'tiered_expr',
      billing_expr: 'p * 2 + cr * 0.2 + c * 6',
    })
    const uncached = model({
      billing_mode: 'tiered_expr',
      billing_expr: 'p * 2 + c * 6',
    })
    const extras = { ...zeroExtras, cacheReadTokens: 1000 }
    expect(estimateComparisonCost(cached, 0, 0, extras, {}).cost).toBeCloseTo(
      0.0002
    )
    expect(estimateComparisonCost(uncached, 0, 0, extras, {}).cost).toBeCloseTo(
      0.002
    )
  })

  it.each([-1, 0.5, 2147483648, Number.POSITIVE_INFINITY])(
    'rejects invalid token quantity %s without returning a charge',
    (quantity) => {
      expect(
        estimateComparisonCost(model(), quantity, 0, zeroExtras, {})
      ).toEqual({ error: 'Enter valid token counts between 0 and 2147483647.' })
    }
  )

  it('preserves zero-priced and fixed-per-request estimates and refuses missing request context or task usage', () => {
    expect(
      estimateComparisonCost(
        model({ model_ratio: 0 }),
        1000,
        1000,
        zeroExtras,
        {}
      ).cost
    ).toBe(0)
    expect(
      estimateComparisonCost(
        model({ quota_type: 1, model_price: 0.01 }),
        1000,
        1000,
        zeroExtras,
        {}
      ).cost
    ).toBe(0.01)
    expect(
      estimateComparisonCost(
        model({
          billing_mode: 'tiered_expr',
          billing_expr:
            'param("fast") == true ? tier("fast", fixed(1)) : tier("standard", fixed(0.1))',
        }),
        1,
        1,
        zeroExtras,
        {}
      )
    ).toEqual({
      error: 'Additional request context is required to estimate this price.',
    })
    expect(
      estimateComparisonCost(
        model({
          billing_usage_schema: { seconds: { type: 'number', unit: 'second' } },
        }),
        1,
        1,
        zeroExtras,
        {}
      )
    ).toEqual({
      error: 'Token estimation is not available for this billing mode.',
    })
  })
})
