import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { DirectionProvider } from '@/context/direction-provider'
import { ThemeProvider } from '@/context/theme-provider'
import type {
  ApiResponse,
  PlanRecord,
  SelfSubscriptionData,
} from '@/features/subscriptions/types'
import { api } from '@/lib/api'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { Wallet } from '..'
import { CreemProductsSection } from '../components/creem-products-section'
import { SubscriptionPlansCard } from '../components/subscription-plans-card'
import { WalletStatsCard } from '../components/wallet-stats-card'

let client: QueryClient
let plans: Deferred<ApiResponse<PlanRecord[]>>
let subscriptions: Deferred<ApiResponse<SelfSubscriptionData>>

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void }

function deferred<T>(): Deferred<T> {
  let complete: (value: T) => void
  const promise = new Promise<T>((resolve) => {
    complete = resolve
  })
  return { promise, resolve: (value: T) => complete(value) }
}

it('keeps all three metrics in one wallet panel while loading and after the data arrives', () => {
  const { container, rerender } = render(
    <WalletStatsCard user={null} loading />
  )
  const card = container.querySelector('[data-slot=card]')
  expect(card).toHaveClass('py-0', 'gap-0')
  expect(card?.querySelector('.grid-cols-3')).toHaveClass('p-2.5', 'md:p-3')
  expect(card?.querySelector('.grid-cols-3')?.children).toHaveLength(3)
  expect(card?.querySelectorAll('.rounded-tile')).toHaveLength(3)
  rerender(<WalletStatsCard user={null} />)
  expect(
    screen.getByText('Current Balance').closest('.rounded-tile')
  ).toHaveClass('bg-tone-green')
  expect(card).toContainElement(screen.getByText('Current Balance'))
  expect(card).toContainElement(screen.getByText('API Requests'))
  expect(screen.getByText('Remaining quota')).toHaveClass(
    'text-muted-foreground'
  )
})

it('lets a keyboard user choose a product after its placeholders resolve', async () => {
  const product = {
    name: 'Starter pack',
    productId: 'starter',
    price: 10,
    quota: 100,
    currency: 'USD' as const,
  }
  const user = userEvent.setup()
  const select = vi.fn()
  const { container, rerender } = render(
    <CreemProductsSection
      products={[product]}
      onProductSelect={select}
      loading
    />
  )
  expect(container.querySelector('[data-slot=skeleton]')).toHaveClass(
    'rounded-tile'
  )
  rerender(
    <CreemProductsSection products={[product]} onProductSelect={select} />
  )
  const item = screen.getByRole('button', { name: /Starter pack/ })
  expect(item).toHaveClass('rounded-tile', 'bg-tone-blue')
  await user.tab()
  expect(item).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(select).toHaveBeenCalledWith(product)
})

const noSubscriptions: SelfSubscriptionData = {
  billing_preference: 'wallet_only',
  subscriptions: [],
  all_subscriptions: [],
}

const monthly: PlanRecord = {
  plan: {
    id: 1,
    title: 'Monthly plan',
    price_amount: 10,
    currency: 'USD',
    duration_unit: 'month',
    duration_value: 1,
    quota_reset_period: 'never',
    enabled: true,
    sort_order: 0,
    max_purchase_per_user: 0,
    total_amount: 500000,
    allow_balance_pay: true,
    allow_wallet_overflow: true,
  },
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['status'], { price: 1 })
  plans = deferred<ApiResponse<PlanRecord[]>>()
  subscriptions = deferred<ApiResponse<SelfSubscriptionData>>()
  const topup = deferred<unknown>()
  useSystemConfigStore.getState().setLoading(false)
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    switch (url) {
      case '/api/subscription/plans':
        return { data: await plans.promise }
      case '/api/subscription/self':
        return { data: await subscriptions.promise }
      case '/api/user/topup/info':
        return { data: await topup.promise }
      case '/api/user/self':
        return { data: { success: true, data: { id: 1, quota: 0 } } }
      case '/api/user/aff':
        return { data: { success: true, data: '' } }
      case '/api/status':
        return { data: { success: true, data: { price: 1 } } }
      default:
        throw new Error(`Unexpected wallet request: ${url}`)
    }
  })
})

afterEach(() => {
  cleanup()
  client.clear()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.classList.remove('light', 'dark')
})

function renderWalletContent(children: ReactNode) {
  return render(
    <QueryClientProvider client={client}>
      <DirectionProvider>
        <ThemeProvider defaultTheme='light'>{children}</ThemeProvider>
      </DirectionProvider>
    </QueryClientProvider>
  )
}

it('keeps recharge full width without a subscription placeholder while availability is unknown or empty', async () => {
  renderWalletContent(<Wallet />)
  const grid = document.querySelector('#wallet-add-funds')?.parentElement
  expect(grid).toBeInTheDocument()
  expect(grid?.parentElement).toHaveClass('w-full')
  expect(grid?.parentElement).not.toHaveClass('max-w-7xl')
  expect(grid?.children).toHaveLength(1)
  expect(grid).not.toHaveClass(
    'xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]'
  )
  await act(async () => {
    plans.resolve({ success: true, data: [] })
  })
  expect(grid?.children).toHaveLength(1)
  await act(async () => {
    subscriptions.resolve({ success: true, data: noSubscriptions })
  })
  expect(grid?.children).toHaveLength(1)
  expect(grid).not.toHaveClass(
    'xl:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]'
  )
})

it('shows placeholders only for confirmed plans while the user subscription request is pending', async () => {
  const available = vi.fn()
  const { container } = renderWalletContent(
    <SubscriptionPlansCard topupInfo={null} onAvailabilityChange={available} />
  )
  expect(container).toBeEmptyDOMElement()
  await act(async () => {
    plans.resolve({ success: true, data: [monthly] })
  })
  await waitFor(() => expect(available).toHaveBeenLastCalledWith(true))
  expect(container.querySelectorAll('[data-slot=skeleton]')).toHaveLength(3)
  await act(async () => {
    subscriptions.resolve({ success: true, data: noSubscriptions })
  })
  const title = await screen.findByText('Monthly plan')
  expect(title).toBeVisible()
  const plan = title.closest('[data-slot=card]')
  expect(plan?.querySelector('button')).toHaveClass('rounded-inset')
  expect(plan?.closest('[data-slot=card-content]')).toHaveClass(
    'p-2.5',
    'md:p-3'
  )
  expect(title.closest('[data-slot=card]')).toHaveClass(
    'rounded-tile',
    'shadow-none'
  )
  expect(
    container.querySelector('[data-slot=skeleton]')
  ).not.toBeInTheDocument()
})

it('retains historical subscriptions without inventing purchasable plan placeholders', async () => {
  const available = vi.fn()
  const { container } = renderWalletContent(
    <SubscriptionPlansCard topupInfo={null} onAvailabilityChange={available} />
  )
  await act(async () => {
    subscriptions.resolve({
      success: true,
      data: {
        ...noSubscriptions,
        all_subscriptions: [
          {
            subscription: {
              id: 1,
              user_id: 1,
              plan_id: 1,
              status: 'expired',
              start_time: 1,
              end_time: 2,
              amount_total: 500000,
              amount_used: 0,
            },
          },
        ],
      },
    })
  })
  await waitFor(() => expect(available).toHaveBeenLastCalledWith(true))
  expect(container.querySelectorAll('[data-slot=skeleton]')).toHaveLength(2)
  await act(async () => {
    plans.resolve({ success: true, data: [] })
  })
  expect(await screen.findByText('Subscription #1')).toBeVisible()
  expect(screen.getByText('No plans available')).toBeVisible()
})
