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
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'
import { Route as PricingRoute } from '@/routes/pricing'
import { Route as CompareRoute } from '@/routes/pricing/compare'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

import { Pricing } from '..'
import { ModelCard } from '../components/model-card'
import { ModelComparison } from '../components/model-comparison'
import { ModelComparisonTable } from '../components/model-comparison-table'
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
  if (models) {
    client.setQueryData(['pricing'], {
      success: true,
      data: models,
      vendors: [],
      group_ratio: { default: 1, premium: 3 },
      usable_group: {
        default: { desc: '', ratio: 1 },
        premium: { desc: '', ratio: 3 },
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
  const router = createRouter({
    routeTree: root.addChildren([pricing, comparison]),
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
  clients.splice(0).forEach((client) => client.clear())
  useSystemConfigStore.getState().setConfig({ currency: originalCurrency })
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

describe('model comparison', () => {
  it('keeps the displayed group filter when replacing a model restored with an unsupported group', async () => {
    const user = userEvent.setup()
    await renderComparison(
      '/pricing/compare?first=model-a&firstGroup=premium',
      [
        model({ enable_groups: ['default'] }),
        model({
          id: 2,
          model_name: 'premium-model',
          enable_groups: ['premium'],
        }),
      ]
    )
    expect(
      await screen.findByRole('combobox', { name: 'First model group' })
    ).toHaveValue('All Groups')
    await user.click(screen.getByRole('combobox', { name: 'First model' }))
    await user.click(screen.getByRole('option', { name: 'premium-model' }))
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'First model' })
      ).toHaveTextContent('premium-model')
    )
    expect(
      screen.getByRole('combobox', { name: 'First model group' })
    ).toHaveValue('All Groups')
  })

  it('uses the model square header and page width while keeping group selectors above the model cards', async () => {
    await renderComparison('/pricing/compare?first=model-a&second=model-b')
    const title = await screen.findByRole('heading', {
      name: 'Model comparison',
    })
    expect(title.closest('header')).toHaveClass('pt-5', 'sm:pt-7')
    expect(title.closest('.max-w-\\[1800px\\]')).not.toBeNull()
    const section = screen.getByRole('region', { name: 'Models to compare' })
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
    expect(
      within(section).queryByRole('button', { name: 'Copy model name' })
    ).not.toBeInTheDocument()
    expect(
      within(section).queryByRole('button', { name: 'Details' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: 'Model Group' })
    ).not.toBeInTheDocument()
  })

  it('filters the model dropdown by the group selected first and renders compact catalog cards with search', async () => {
    const user = userEvent.setup()
    await renderComparison('/pricing/compare', [
      model({ enable_groups: ['default'] }),
      model({
        id: 2,
        model_name: 'premium-model',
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
    expect(
      within(option).getByRole('heading', { name: 'premium-model' })
    ).toBeVisible()
    expect(within(option).getByText('Premium description')).toBeVisible()
    expect(within(option).getByText('$6')).toBeVisible()
    expect(within(option).queryByRole('button')).not.toBeInTheDocument()
    expect(within(option).queryByText('Groups')).not.toBeInTheDocument()
    expect(within(option).queryByText('Endpoints')).not.toBeInTheDocument()
    expect(within(option).queryByText('Tags')).not.toBeInTheDocument()
    await user.type(screen.getByPlaceholderText('Search models...'), 'missing')
    expect(await screen.findByText('No model found.')).toBeVisible()
    await user.clear(screen.getByPlaceholderText('Search models...'))
    await user.click(screen.getByRole('option', { name: 'premium-model' }))
    expect(
      screen.getByRole('combobox', { name: 'First model' })
    ).toHaveTextContent('premium-model')
  })

  it('limits groups to the selected model and restores the full group list when the model is cleared', async () => {
    const user = userEvent.setup()
    await renderComparison('/pricing/compare?first=model-a', [
      model({ enable_groups: ['default'] }),
      model({ id: 2, model_name: 'premium-model', enable_groups: ['premium'] }),
    ])
    await user.click(
      await screen.findByRole('combobox', { name: 'First model group' })
    )
    expect(screen.getByRole('option', { name: 'default' })).toBeVisible()
    expect(
      screen.queryByRole('option', { name: 'premium' })
    ).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(
      screen.getAllByRole('button', { name: 'Clear selection' })[0]
    )
    await user.click(
      screen.getByRole('combobox', { name: 'First model group' })
    )
    expect(await screen.findByRole('option', { name: 'premium' })).toBeVisible()
  })

  it('preserves independent model groups through URL restoration and model swapping', async () => {
    const user = userEvent.setup()
    const router = await renderComparison(
      '/pricing/compare?first=model-a&second=model-b&firstGroup=premium&secondGroup=default'
    )
    const table = await screen.findByRole('table', {
      name: 'Model price comparison',
    })
    const input = within(table).getByRole('row', { name: /^Input / })
    expect(
      within(input)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['Input', '$6/ 1M tokens', '$4/ 1M tokensLower price'])
    await user.click(screen.getByRole('button', { name: 'Swap models' }))
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        first: 'model-b',
        second: 'model-a',
        firstGroup: 'default',
        secondGroup: 'premium',
      })
    )
    expect(
      screen.getByRole('combobox', { name: 'First model group' })
    ).toHaveValue('default')
    expect(
      screen.getByRole('combobox', { name: 'Second model group' })
    ).toHaveValue('premium')
  })

  it('falls back to all supported groups when a restored group does not contain the selected model', async () => {
    await renderComparison(
      '/pricing/compare?first=model-a&second=model-b&firstGroup=premium',
      [
        model({ enable_groups: ['default'] }),
        model({ id: 2, model_name: 'model-b' }),
      ]
    )
    expect(
      await screen.findByRole('combobox', { name: 'First model group' })
    ).toHaveValue('All Groups')
    const input = screen.getByRole('row', { name: /^Input / })
    expect(input).toHaveTextContent('$2')
    expect(
      within(input).queryByText('Unavailable in this group')
    ).not.toBeInTheDocument()
  })
  it('shows loading feedback until the pricing request resolves', async () => {
    let resolvePricing!: (result: unknown) => void
    vi.spyOn(api, 'get').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePricing = resolve
        })
    )
    await renderComparison('/pricing/compare', null)
    expect(await screen.findByText('Loading...')).toBeVisible()
    resolvePricing({ data: { success: true, data: [], vendors: [] } })
    expect(await screen.findByText('No models available')).toBeVisible()
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
  })

  it('keeps model names visible on mobile and uses the shared drawer to select the second model', async () => {
    Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
      configurable: true,
      value: vi.fn(),
    })
    vi.stubGlobal('innerWidth', 390)
    const user = userEvent.setup()
    await renderComparison('/pricing/compare?first=model-a')
    const first = await screen.findByRole('combobox', { name: 'First model' })
    expect(within(first).getByText('model-a')).not.toHaveClass('hidden')
    const second = screen.getByRole('combobox', { name: 'Second model' })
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
    expect(within(second).getByText('model-b')).not.toHaveClass('hidden')
    expect(
      screen
        .getByRole('region', { name: 'Models to compare' })
        .querySelector('.grid')
    ).toHaveClass('grid-cols-1', 'md:grid-cols-2')
    await user.click(
      screen.getByRole('combobox', { name: 'First model group' })
    )
    await user.click(await screen.findByRole('option', { name: 'premium' }))
    expect(
      screen.getByRole('combobox', { name: 'First model group' })
    ).toHaveValue('premium')
  })
  it('places the compare action before existing card actions and activates it with the keyboard', async () => {
    const user = userEvent.setup()
    const compare = vi.fn()
    const details = vi.fn()
    render(<ModelCard model={model()} onClick={details} onCompare={compare} />)
    const button = screen.getByRole('button', { name: 'Compare model' })
    expect(screen.getAllByRole('button')[0]).toBe(button)
    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(compare).toHaveBeenCalledWith('model-a')
    expect(details).not.toHaveBeenCalled()
  })

  it('carries card price settings into comparison and updates prices after selecting a different second model', async () => {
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
      rechargePrice: true,
    })
    expect(screen.getByRole('button', { name: 'Swap models' })).toBeDisabled()

    await user.click(screen.getByRole('combobox', { name: 'Second model' }))
    const search = screen.getByPlaceholderText('Search models...')
    await user.type(search, 'model-b')
    expect(
      screen.queryByRole('option', { name: 'model-a' })
    ).not.toBeInTheDocument()
    await user.keyboard('{ArrowDown}{Enter}')
    const table = await screen.findByRole('table', {
      name: 'Model price comparison',
    })
    const input = within(table).getByRole('row', { name: /^Input / })
    expect(input).toHaveTextContent('$0.003')
    expect(input).toHaveTextContent('$0.006')
    expect(
      screen.getByRole('combobox', { name: 'Second model' })
    ).toHaveAttribute('aria-expanded', 'false')
    await user.click(screen.getByRole('button', { name: 'Swap models' }))
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        first: 'model-b',
        second: 'model-a',
      })
    )
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent)
    ).toEqual(['Comparison item', 'model-bpremium', 'model-apremium'])
    await user.click(screen.getByRole('button', { name: '/1M' }))
    await waitFor(() => expect(input).toHaveTextContent('$3'))
    await user.click(screen.getByRole('button', { name: 'Standard' }))
    await waitFor(() => expect(input).toHaveTextContent('$6'))
    await user.click(screen.getByRole('link', { name: 'Back to Model Square' }))
    expect(
      await screen.findByRole('heading', { name: 'Model Square' })
    ).toBeVisible()
    expect(router.state.location.search).toMatchObject({
      group: 'premium',
      tokenUnit: 'M',
      rechargePrice: false,
    })
  })

  it('restores both model selections from the URL and changes only the selected model group price', async () => {
    const user = userEvent.setup()
    await renderComparison('/pricing/compare?first=model-a&second=model-b')
    const table = await screen.findByRole('table', {
      name: 'Model price comparison',
    })
    expect(
      screen.getByRole('combobox', { name: 'First model' })
    ).toHaveTextContent('model-a')
    expect(
      screen.getByRole('combobox', { name: 'Second model' })
    ).toHaveTextContent('model-b')
    const input = within(table).getByRole('row', { name: /^Input / })
    expect(input).toHaveTextContent('$2')
    await user.click(
      screen.getByRole('combobox', { name: 'Second model group' })
    )
    await user.click(screen.getByRole('option', { name: 'premium' }))
    await waitFor(() => expect(input).toHaveTextContent('$12'))
    expect(input).toHaveTextContent('$2')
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
    'shows an actionable empty state for %s without inventing prices',
    async (_, models, entry, message) => {
      await renderComparison(entry, [...models])
      expect(await screen.findByText(message)).toBeVisible()
      expect(
        screen.queryByRole('table', { name: 'Model price comparison' })
      ).not.toBeInTheDocument()
      if (models.length === 1) {
        expect(
          screen.getByRole('combobox', { name: 'Second model' })
        ).toBeDisabled()
      }
      if (entry.includes('removed')) {
        expect(
          screen.getByRole('combobox', { name: 'First model' })
        ).toHaveAttribute('aria-invalid', 'true')
      }
    }
  )

  it('shows a retry action after the pricing request fails and recovers when it succeeds', async () => {
    const request = vi
      .spyOn(api, 'get')
      .mockRejectedValueOnce(new Error('pricing unavailable'))
    await renderComparison('/pricing/compare', null)
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeVisible()
    request.mockResolvedValueOnce({
      data: { success: true, data: [], vendors: [] },
    })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No models available')).toBeVisible()
  })
})

describe('comparison price semantics', () => {
  it('applies each selected group to dynamic usage prices independently', () => {
    render(
      <ModelComparisonTable
        models={[
          model({
            billing_mode: 'tiered_expr',
            billing_expr: 'tier("base", u("seconds") * 0.4)',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          }),
          model({
            id: 2,
            model_name: 'model-b',
            billing_mode: 'tiered_expr',
            billing_expr: 'tier("base", u("seconds") * 0.4)',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
            },
          }),
        ]}
        selectedGroups={['premium', 'default']}
        options={{}}
      />
    )
    const row = screen.getByRole('row', { name: /^Pricing / })
    const cells = within(row).getAllByRole('cell')
    expect(cells[1]).toHaveTextContent('1.2/s')
    expect(cells[2]).toHaveTextContent('0.4/s')
  })

  it('preserves zero prices and highlights the lower price while keeping long model names inside a scrollable table', () => {
    const longName = `provider/${'very-long-model-name-'.repeat(10)}`
    render(
      <ModelComparisonTable
        models={[
          model({ model_name: longName, cache_ratio: 0 }),
          model({
            id: 2,
            model_name: 'model-b',
            model_ratio: 2,
            cache_ratio: 0.5,
          }),
        ]}
        options={{ tokenUnit: 'M', selectedGroup: 'premium' }}
      />
    )
    const table = screen.getByRole('table', { name: 'Model price comparison' })
    const cache = within(table).getByRole('row', { name: /^Cache Read / })
    expect(cache).toHaveTextContent('$0')
    expect(cache).toHaveTextContent('$6')
    expect(within(cache).getByText('Lower price')).toBeVisible()
    expect(
      within(table).getByRole('columnheader', { name: longName })
    ).toHaveTextContent(longName)
    expect(table).toHaveClass('min-w-[600px]')
    expect(table.parentElement).toHaveClass('overflow-x-auto')
  })

  it('does not compare token prices with per-request prices', () => {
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
    const request = screen.getByRole('row', { name: /^Per-request / })
    expect(request).toHaveTextContent('$0.01')
    expect(request).toHaveTextContent('/ request')
  })

  it('marks a model unavailable instead of falling back to its cheapest group', () => {
    render(
      <ModelComparisonTable
        models={[
          model(),
          model({ id: 2, model_name: 'model-b', enable_groups: ['default'] }),
        ]}
        options={{ selectedGroup: 'premium' }}
      />
    )
    const input = screen.getByRole('row', { name: /^Input / })
    expect(input).toHaveTextContent('$6')
    expect(input).toHaveTextContent('Unavailable in this group')
    expect(within(input).queryByText('Lower price')).not.toBeInTheDocument()
  })

  it('uses the existing dynamic display and never substitutes legacy ratio prices for unconfigured usage billing', () => {
    render(
      <ModelComparisonTable
        models={[
          model({
            billing_mode: 'tiered_expr',
            billing_expr: 'tier("base", u("seconds") * 0.4)',
            billing_usage_schema: {
              seconds: { type: 'number', unit: 'second' },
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
    expect(screen.getByText(/0\.4/)).toBeVisible()
    expect(screen.getByText('Not configured')).toBeVisible()
    expect(screen.queryByText('Lower price')).not.toBeInTheDocument()
    expect(screen.queryByText('$0.002')).not.toBeInTheDocument()
  })
})
