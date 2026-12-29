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
import { createInstance } from 'i18next'
import { afterEach, expect, test } from 'vitest'

import zhTW from '@/i18n/locales/zh-TW.json'
import zh from '@/i18n/locales/zh.json'
import {
  formatBillingCurrencyFromUSD,
  formatCurrencyFromUSD,
  formatQuotaWithCurrency,
  getCurrencyLabel,
  normalizeQuotaParams,
} from '@/lib/currency'
import {
  DEFAULT_CURRENCY_CONFIG,
  useSystemConfigStore,
} from '@/stores/system-config-store'

afterEach(() =>
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
)

test('USD uses localized currency formatting without changing precision, signs or compact notation', () => {
  useSystemConfigStore
    .getState()
    .setConfig({ currency: { ...DEFAULT_CURRENCY_CONFIG, usdExchangeRate: 7 } })
  expect(getCurrencyLabel()).toBe('USD')
  expect(formatQuotaWithCurrency(500_000, { locale: 'zh-CN' })).toBe('$1')
  expect(formatCurrencyFromUSD(-1234.5, { locale: 'en-US' })).toBe('-$1,234.5')
  expect(formatBillingCurrencyFromUSD(12.5, { locale: 'fr-FR' })).toMatch(
    /^12,5\s+\$$/u
  )
  expect(
    formatBillingCurrencyFromUSD(12.5, { locale: 'en-US', showSymbol: false })
  ).toBe('12.5')
  expect(formatCurrencyFromUSD(12000, { locale: 'en-US', compact: true })).toBe(
    '$12K'
  )
})

test.each([
  ['CNY', 'CNY', '¥14', '¥14'],
  ['CUSTOM', '€', '€ 4', '€ 4'],
  ['TOKENS', 'Tokens', '1000k', '$2'],
] as const)(
  'preserves %s balances and the billing-only fallback',
  (quotaDisplayType, label, balance, price) => {
    useSystemConfigStore.getState().setConfig({
      currency: {
        ...DEFAULT_CURRENCY_CONFIG,
        quotaDisplayType,
        usdExchangeRate: 7,
        customCurrencySymbol: '€',
        customCurrencyExchangeRate: 2,
      },
    })
    expect(getCurrencyLabel()).toBe(label)
    expect(formatCurrencyFromUSD(2, { locale: 'en-US' })).toBe(balance)
    expect(formatBillingCurrencyFromUSD(2, { locale: 'en-US' })).toBe(price)
  }
)

test('the USD unit stays stable when switching interface languages', async () => {
  const i18n = createInstance()
  await i18n.init({ lng: 'zhCN', resources: { zhCN: zh, zhTW } })
  for (const [language, name] of [
    ['zhCN', 'USD'],
    ['zhTW', 'USD'],
    ['en', 'USD'],
    ['fr', 'USD'],
    ['ja', 'USD'],
    ['vi', 'USD'],
    ['ru', 'USD'],
    ['invalid', 'USD'],
  ]) {
    await i18n.changeLanguage(language)
    expect(getCurrencyLabel(i18n.t)).toBe(name)
    expect(formatQuotaWithCurrency(1, { digitsSmall: 6, t: i18n.t })).toBe(
      '$0.000002'
    )
  }
})

test('normalizes only legacy quota fields, not payment amounts or user text', () => {
  const cashLimit = { max: '$3.00' }
  expect(normalizeQuotaParams(cashLimit, 'Payment limit')).toBe(cashLimit)
  expect(
    normalizeQuotaParams(
      { min: '2.000000 pts' },
      'Minimum transfer quota is {{min}}!'
    )
  ).toEqual({ min: '$2.000000' })
  for (const quota of [
    '$1.250000',
    '＄1.250000',
    '$/￥1.250000',
    '1.250000 pts',
    '\u24c51.250000',
  ]) {
    expect(
      normalizeQuotaParams({ quota, amount: '$3.00', name: '10 pts' })
    ).toEqual({ quota: '$1.250000', amount: '$3.00', name: '10 pts' })
  }
  useSystemConfigStore.getState().setConfig({
    currency: {
      ...DEFAULT_CURRENCY_CONFIG,
      quotaDisplayType: 'CUSTOM',
      customCurrencySymbol: '$',
    },
  })
  const customAmount = { quota: '$1.250000' }
  expect(normalizeQuotaParams(customAmount)).toBe(customAmount)
})
