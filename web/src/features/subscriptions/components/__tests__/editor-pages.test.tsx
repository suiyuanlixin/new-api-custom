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
import { afterEach, expect, it, vi } from 'vitest'

import { RedemptionsDialogs } from '@/features/redemption-codes/components/redemptions-dialogs'
import { RedemptionsPrimaryButtons } from '@/features/redemption-codes/components/redemptions-primary-buttons'
import { RedemptionsProvider } from '@/features/redemption-codes/components/redemptions-provider'
import { useEditorPage } from '@/hooks/use-editor-page'
import { api } from '@/lib/api'
import { Route as CodeRoute } from '@/routes/_authenticated/redemption-codes'
import { Route as PlanRoute } from '@/routes/_authenticated/subscriptions'

import { SubscriptionsDialogs } from '../subscriptions-dialogs'
import { SubscriptionsPrimaryButtons } from '../subscriptions-primary-buttons'
import { SubscriptionsProvider } from '../subscriptions-provider'

const plan = {
  plan: {
    id: 24,
    title: 'Standard plan',
    duration_unit: 'month',
    duration_value: 1,
    price_amount: 12,
    enabled: true,
    quota_reset_period: 'never',
  },
}

function PlanList() {
  return (
    <SubscriptionsProvider>
      <SubscriptionsPrimaryButtons />
      <SubscriptionsDialogs />
    </SubscriptionsProvider>
  )
}
function CodeList() {
  const navigation = useEditorPage()
  return (
    <RedemptionsProvider navigation={navigation}>
      <RedemptionsPrimaryButtons />
      <RedemptionsDialogs />
    </RedemptionsProvider>
  )
}

async function renderPage(
  feature: 'plans' | 'codes',
  query: string,
  confirmed = true
) {
  const plans = feature === 'plans'
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: 0 },
    },
  })
  client.setQueryData(['system-options'], {
    success: true,
    data: [
      { key: 'payment_setting.compliance_confirmed', value: String(confirmed) },
      { key: 'payment_setting.compliance_terms_version', value: 'v1' },
    ],
  })
  client.setQueryData(['admin-subscription-plans', 0], [plan])
  vi.spyOn(api, 'get').mockImplementation(async (path) => ({
    data: {
      success: true,
      data:
        path === '/api/redemption/18'
          ? {
              id: 18,
              status: 1,
              name: 'Winter',
              quota: 500000,
              expired_time: 0,
            }
          : [],
    },
  }))
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [`/?${query}`] }),
    routeTree: createRootRoute({
      component: plans ? PlanList : CodeList,
      validateSearch: plans
        ? PlanRoute.options.validateSearch
        : CodeRoute.options.validateSearch,
    }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return { router, client }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('opens the targeted plan directly, keeps an active draft during refresh, and returns to create a new plan', async () => {
  const user = userEvent.setup()
  const { router, client } = await renderPage('plans', 'editor=24')
  const title = await screen.findByDisplayValue('Standard plan')
  await user.type(title, ' revised')
  await act(async () => {
    client.setQueryData(
      ['admin-subscription-plans', 0],
      [{ plan: { ...plan.plan, title: 'Renamed by colleague' } }]
    )
  })
  expect(title).toHaveValue('Standard plan revised')
  const editor = screen.getByRole('dialog')
  expect(editor).toHaveAttribute('data-workspace-page', 'true')
  await user.click(within(editor).getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(router.state.location.href).toBe('/'))
  await user.click(screen.getByRole('button', { name: 'Create Plan' }))
  expect(
    await screen.findByRole('dialog', { name: 'Create new subscription plan' })
  ).toBeVisible()
  expect(router.state.location.search).toMatchObject({ editor: 'new' })
})

it.each([
  { confirmed: false, id: 24, reason: /locked until/ },
  { confirmed: true, id: 17, reason: /Not found/ },
])(
  'rejects an unavailable plan link (confirmed: $confirmed) without falling through to creation',
  async ({ confirmed, id, reason }) => {
    await renderPage('plans', `editor=${String(id)}`, confirmed)
    expect(await screen.findByText(reason)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
  }
)

it('opens a redemption directly by id, preserving the filter and page on return', async () => {
  const user = userEvent.setup()
  const { router } = await renderPage('codes', 'editor=18&page=4&filter=winter')
  expect(await screen.findByDisplayValue('Winter')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ page: 4, filter: 'winter' })
  )
  await user.click(screen.getByRole('button', { name: 'Create Code' }))
  expect(
    await screen.findByRole('dialog', { name: 'Create Redemption Code' })
  ).toBeVisible()
  expect(router.state.location.search).toMatchObject({
    page: 4,
    filter: 'winter',
    editor: 'new',
  })
})
