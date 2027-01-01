import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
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

it('emphasizes the balance and keeps team allowances separate from usage totals', () => {
  const user = { quota: 5000000, used_quota: 500000, request_count: 42 }
  const { rerender } = render(<WalletStatsCard user={user} />)
  expect(screen.getByText('$10')).toHaveClass('text-base', 'sm:text-3xl')
  expect(screen.getByText('$1')).toHaveClass('sm:text-2xl')
  expect(screen.getByText('42')).toHaveClass('sm:text-2xl')
  expect(screen.queryByText('My available allowance')).not.toBeInTheDocument()
  rerender(<WalletStatsCard user={user} myAllowance={null} />)
  expect(screen.getByText('My available allowance')).toBeVisible()
  expect(screen.getByText('Unlimited')).toBeVisible()
  expect(screen.getByText('$10')).toHaveClass('sm:text-3xl')
})

it('keeps recharge full width without a subscription placeholder while availability is unknown or empty', async () => {
  renderWalletContent(<Wallet />)
  expect(await screen.findByText('Current Balance')).toHaveClass(
    'wrap-anywhere'
  )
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

it('never shows the referral program or requests the referral code on the wallet page', async () => {
  const post = vi.spyOn(api, 'post')
  renderWalletContent(<Wallet />)
  await act(async () => {
    plans.resolve({ success: true, data: [] })
    subscriptions.resolve({ success: true, data: noSubscriptions })
  })

  expect(screen.queryByText('Referral Program')).not.toBeInTheDocument()
  expect(screen.queryByText('Transfer to Balance')).not.toBeInTheDocument()
  expect(screen.queryByText('Invites')).not.toBeInTheDocument()
  expect(api.get).not.toHaveBeenCalledWith('/api/user/aff')
  expect(post).not.toHaveBeenCalledWith(
    '/api/user/aff_transfer',
    expect.anything()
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
  expect(await screen.findByText('Monthly plan')).toBeVisible()
  expect(
    container.querySelector('[data-slot=skeleton]')
  ).not.toBeInTheDocument()
})

it('labels wallet prices in USD and gateway-only prices in the payment currency', async () => {
  renderWalletContent(<SubscriptionPlansCard topupInfo={null} />)
  await act(async () => {
    subscriptions.resolve({ success: true, data: noSubscriptions })
    plans.resolve({
      success: true,
      data: [
        monthly,
        {
          plan: {
            ...monthly.plan,
            id: 2,
            title: 'Card only',
            allow_balance_pay: false,
          },
        },
      ],
    })
  })
  expect(await screen.findByText('$10.00')).toBeVisible()
  expect(screen.getByText('10.00 (payment currency)')).toHaveClass(
    'wrap-anywhere',
    'tabular-nums'
  )
  expect(screen.getByText('Card only')).not.toHaveClass('truncate')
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
