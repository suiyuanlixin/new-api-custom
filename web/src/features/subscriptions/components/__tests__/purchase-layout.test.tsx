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
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { SubscriptionPurchaseDialog } from '../dialogs/subscription-purchase-dialog'

it('shows long plan names and the amount due separately from disabled balance payment', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: 0, retry: false } },
  })
  const title = 'Developer plan with an extended usage allowance'
  render(
    <QueryClientProvider client={client}>
      <SubscriptionPurchaseDialog
        open
        onOpenChange={vi.fn()}
        plan={{
          plan: {
            id: 1,
            title,
            price_amount: 12,
            currency: 'USD',
            duration_unit: 'month',
            duration_value: 1,
            quota_reset_period: 'never',
            enabled: true,
            sort_order: 0,
            allow_balance_pay: false,
            allow_wallet_overflow: false,
            max_purchase_per_user: 1,
            total_amount: 500000,
          },
        }}
      />
    </QueryClientProvider>
  )
  const plan = await screen.findByText(title)
  expect(screen.getByRole('dialog')).toHaveAttribute(
    'data-workspace-page',
    'true'
  )
  expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
  expect(plan).toHaveClass('min-w-0', 'wrap-anywhere')
  const total = screen.getByText('Amount Due').parentElement
  expect(total).toHaveClass('bg-secondary', 'rounded-control')
  expect(total).toHaveTextContent('12.00 (payment currency)')
  const payment = screen.getByRole('button', { name: 'Pay with Balance' })
  expect(payment).toBeDisabled()
  expect(payment.closest('.rounded-tile')).toHaveClass('bg-muted')
  expect(payment.closest('.rounded-tile')).not.toContainElement(total)
})
