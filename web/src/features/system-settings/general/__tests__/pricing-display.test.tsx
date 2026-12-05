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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createInstance } from 'i18next'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, test, vi } from 'vitest'

import zh from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { PricingSection } from '../pricing-section'

afterEach(() => vi.restoreAllMocks())

async function renderPricingDisplay(displayMode: 'USD' | 'CNY' | 'CUSTOM') {
  const i18n = createInstance()
  await i18n.init({ lng: 'zh', resources: { zh } })
  const client = new QueryClient()
  const router = createRouter({
    routeTree: createRootRoute({
      component: function PricingFixture() {
        const [actions, setActions] = useState<HTMLDivElement | null>(null)
        return (
          <>
            <div ref={setActions} />
            <SettingsPageProvider actionsContainer={actions}>
              <PricingSection
                defaultValues={{
                  QuotaPerUnit: 500000,
                  USDExchangeRate: 1,
                  DisplayInCurrencyEnabled: true,
                  DisplayTokenStatEnabled: true,
                  general_setting: {
                    quota_display_type: displayMode,
                    custom_currency_symbol: '¤',
                    custom_currency_exchange_rate: 2,
                  },
                }}
              />
            </SettingsPageProvider>
          </>
        )
      },
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>
  )
  return i18n
}

test.each([
  ['USD', '积分换算率'],
  ['CNY', '每积分对应的人民币金额'],
  ['CUSTOM', '积分换算率'],
] as const)(
  '%s display explains the conversion from points in Chinese',
  async (mode, label) => {
    await renderPricingDisplay(mode)
    const rate = await screen.findByRole('spinbutton', { name: label })
    expect(rate).toHaveValue(1)
    expect(rate).toHaveAccessibleDescription('设置 1 积分对应多少元人民币。')
    expect(screen.queryByText(/美元|\bUSD\b/)).not.toBeInTheDocument()
  }
)

test('saving the points conversion rate still updates the existing option', async () => {
  const save = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const i18n = await renderPricingDisplay('USD')
  const rate = await screen.findByRole('spinbutton', { name: '积分换算率' })
  fireEvent.change(rate, { target: { value: '7.3' } })
  fireEvent.click(screen.getByRole('button', { name: i18n.t('Save Changes') }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('/api/option/', {
      key: 'USDExchangeRate',
      value: '7.3',
    })
  )
})
