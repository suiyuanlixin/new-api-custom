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
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { FlowCharts } from '../flow-charts'

vi.mock('@visactor/react-vchart', () => ({ VChart: () => null }))
vi.mock('@visactor/vchart', () => ({
  ThemeManager: { setCurrentTheme: vi.fn() },
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useAuthStore.setState(useAuthStore.getInitialState(), true)
})

it('shows the default user scope and a localized selection count in the flow filter', async () => {
  const user = userEvent.setup()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          user_id: 1,
          username: 'alice',
          node_name: 'north',
          token_id: 11,
          token_name: 'bot',
          use_group: 'default',
          channel_id: 100,
          channel_name: 'east',
          model_name: 'demo',
          count: 2,
          quota: 500000,
          token_used: 200,
        },
      ],
    },
  })
  useAuthStore.getState().auth.setUser({ id: 1, username: 'alice', role: 100 })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <FlowCharts />
    </QueryClientProvider>
  )
  const input = await screen.findByRole('combobox', { name: 'All users' })
  expect(input).toHaveAttribute('placeholder', 'All users')
  await user.click(input)
  await user.click(await screen.findByRole('option', { name: /alice/ }))
  expect(await screen.findByText('1 selected')).toBeVisible()
  await user.keyboard('{Escape}')
  expect(await screen.findByRole('region', { name: 'Flow' })).toHaveClass(
    'overflow-auto'
  )
  client.clear()
})
