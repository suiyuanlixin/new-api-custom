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
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import { beforeEach, expect, it, vi } from 'vitest'

import { BillingHistoryDialog } from '@/features/wallet/components/dialogs/billing-history-dialog'
import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'

import { CreemConfirmDialog } from '../components/dialogs/creem-confirm-dialog'
import { RechargeFormCard } from '../components/recharge-form-card'

const i18n = createInstance()

beforeEach(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'zh',
    fallbackLng: false,
    nsSeparator: false,
    resources: { en, zh },
    interpolation: { escapeValue: false },
  })
})

it('translates billing history statuses and updates them when the language changes', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        total: 3,
        items: ['success', 'pending', 'expired'].map((status, id) => ({
          id,
          status,
          amount: [10, 500_000, 0][id],
          money: [12.5, 4, 20][id],
          trade_no: `order-${id}`,
          payment_method: ['stripe', 'creem', 'stripe'][id],
          create_time: 1,
        })),
      },
    },
  })
  render(
    <I18nextProvider i18n={i18n}>
      <BillingHistoryDialog open onOpenChange={vi.fn()} />
    </I18nextProvider>
  )
  await screen.findByText('order-0')
  for (const label of [
    '成功',
    '待确认',
    '已过期',
    '$12.5',
    '$1',
    '$0',
    '查看支付凭证',
    '20',
  ]) {
    expect(screen.getByText(label)).toBeVisible()
  }
  await act(() => i18n.changeLanguage('en'))
  for (const label of ['Success', 'Pending', 'Expired']) {
    expect(screen.getByText(label)).toBeVisible()
  }
})

it.each([true, false])(
  'keeps the redemption section a peer of the payment sections with the code link as an auxiliary action: %s',
  async (withLink) => {
    const { container } = render(
      <I18nextProvider i18n={i18n}>
        <RechargeFormCard
          topupInfo={{
            enable_online_topup: false,
            enable_stripe_topup: false,
            pay_methods: [],
            min_topup: 1,
            stripe_min_topup: 1,
            amount_options: [],
            discount: {},
          }}
          presetAmounts={[]}
          selectedPreset={null}
          topupAmount={1}
          paymentAmount={0}
          calculating={false}
          paymentLoading={null}
          redemptionCode=''
          redeeming={false}
          topupLink={withLink ? 'https://example.com/redeem' : undefined}
          onSelectPreset={vi.fn()}
          onTopupAmountChange={vi.fn()}
          onPaymentMethodSelect={vi.fn()}
          onRedemptionCodeChange={vi.fn()}
          onRedeem={vi.fn()}
        />
      </I18nextProvider>
    )

    const label = screen.getByText('兑换码')
    expect(label.tagName).toBe('LABEL')
    expect(label).toHaveClass(
      'text-muted-foreground',
      'text-xs',
      'tracking-wider',
      'uppercase'
    )
    const section = label.parentElement?.parentElement
    expect(section).toHaveClass('rounded-tile', 'bg-muted', 'p-3', 'sm:p-4')
    expect(section).not.toHaveClass('bg-paper')
    expect(container.querySelector('.font-display')).toBeNull()
    expect(container.querySelector('.bg-surface-inset')).toBeNull()

    if (withLink) {
      const link = screen.getByRole('link', { name: '获取兑换码' })
      expect(link).toHaveClass('text-muted-foreground', 'text-sm')
      expect(link).toHaveClass('focus-visible:ring-[3px]')
      expect(link).not.toHaveClass('font-semibold', 'font-display')
      expect(link.parentElement).toBe(label.parentElement)
    }
  }
)

it.each([
  ['USD', '$3.00'],
  ['EUR', '€3.00'],
] as const)(
  'shows USD separately from the %s cash price at checkout in both languages',
  async (currency, price) => {
    render(
      <I18nextProvider i18n={i18n}>
        <CreemConfirmDialog
          open
          processing={false}
          onOpenChange={vi.fn()}
          onConfirm={vi.fn()}
          product={{
            name: 'Credit pack',
            productId: 'pack',
            quota: 500_000,
            price: 3,
            currency,
          }}
        />
      </I18nextProvider>
    )
    expect(screen.getByText('$1')).toBeVisible()
    expect(screen.getByText(price)).toBeVisible()
    await act(() => i18n.changeLanguage('en'))
    expect(screen.getByText('$1')).toBeVisible()
    expect(screen.getByText(price)).toBeVisible()
  }
)

it.each([
  { priceRatio: 7.3, paid: '584', saved: '146', full: '146' },
  { priceRatio: 0.000123, paid: '0.0098', saved: '0.0025', full: '0.0025' },
])(
  'translates recharge presets and minimum amount without changing precision at price ratio $priceRatio',
  async ({ priceRatio, paid, saved, full }) => {
    render(rechargeForm(priceRatio, 1))
    expect(screen.getByRole('button', { name: /^\$100 / })).toHaveTextContent(
      `$100优惠 20%支付 ${paid} • 节省 ${saved}`
    )
    expect(screen.getByRole('button', { name: /^\$20 / })).toHaveTextContent(
      `支付 ${full}`
    )
    expect(screen.getByPlaceholderText('最低 1')).toBeVisible()
    await act(() => i18n.changeLanguage('en'))
    expect(screen.getByRole('button', { name: /^\$100 / })).toHaveTextContent(
      `$10020% OFFPay ${paid} • Save ${saved}`
    )
    expect(screen.getByRole('button', { name: /^\$20 / })).toHaveTextContent(
      `Pay ${full}`
    )
    expect(screen.getByPlaceholderText('Minimum 1')).toBeVisible()
    expect(screen.getByText('Amount to pay:')).toHaveClass('wrap-anywhere')
    expect(screen.getByRole('button', { name: /^\$100 / })).toHaveClass(
      'min-w-0',
      'wrap-anywhere'
    )
  }
)

function rechargeForm(
  priceRatio: number,
  amount: number,
  onSelectPreset = vi.fn()
) {
  return (
    <I18nextProvider i18n={i18n}>
      <RechargeFormCard
        topupInfo={{
          enable_online_topup: true,
          enable_stripe_topup: false,
          pay_methods: [],
          min_topup: 1,
          stripe_min_topup: 1,
          amount_options: [100, 20],
          discount: {},
        }}
        presetAmounts={[{ value: 100, discount: 0.8 }, { value: 20 }]}
        selectedPreset={amount === 100 ? 100 : null}
        topupAmount={amount}
        paymentAmount={priceRatio}
        priceRatio={priceRatio}
        calculating={false}
        paymentLoading={null}
        redemptionCode=''
        redeeming={false}
        onSelectPreset={onSelectPreset}
        onTopupAmountChange={vi.fn()}
        onPaymentMethodSelect={vi.fn()}
        onRedemptionCodeChange={vi.fn()}
        onRedeem={vi.fn()}
      />
    </I18nextProvider>
  )
}

it('keeps cleared amounts empty and marks the chosen preset when its value arrives', async () => {
  const user = userEvent.setup()
  const select = vi.fn()
  const { rerender } = render(rechargeForm(1, 1, select))
  const input = screen.getByRole('spinbutton')
  await user.clear(input)
  rerender(rechargeForm(1, 0, select))
  expect(input).toHaveValue(null)
  const preset = screen.getByRole('button', { name: /100/, pressed: false })
  await user.click(preset)
  expect(select).toHaveBeenCalledWith({ value: 100, discount: 0.8 })
  rerender(rechargeForm(1, 100, select))
  expect(input).toHaveValue(100)
  expect(preset).toHaveAttribute('aria-pressed', 'true')
})

it.each([true, false])(
  'places the optional purchase row before the keyboard-accessible redemption form: %s',
  async (withLink) => {
    const onRedeem = vi.fn()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <RechargeFormCard
          topupInfo={{
            enable_online_topup: false,
            enable_stripe_topup: false,
            pay_methods: [],
            min_topup: 1,
            stripe_min_topup: 1,
            amount_options: [],
            discount: {},
          }}
          presetAmounts={[]}
          selectedPreset={null}
          topupAmount={1}
          paymentAmount={0}
          calculating={false}
          paymentLoading={null}
          redemptionCode='sample-code'
          redeeming={false}
          topupLink={withLink ? 'https://example.com/redeem' : undefined}
          onSelectPreset={vi.fn()}
          onTopupAmountChange={vi.fn()}
          onPaymentMethodSelect={vi.fn()}
          onRedemptionCodeChange={vi.fn()}
          onRedeem={onRedeem}
        />
      </I18nextProvider>
    )

    const form = within(screen.getByRole('form', { name: '兑换码' }))
    const input = form.getByRole('textbox', { name: '兑换码' })
    if (withLink) {
      await user.tab()
      const link = screen.getByRole('link', { name: '获取兑换码' })
      expect(link).toHaveFocus()
      expect(form.queryByRole('link')).not.toBeInTheDocument()
      expect(link).toHaveAttribute('href', 'https://example.com/redeem')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    } else {
      expect(
        screen.queryByRole('link', { name: '获取兑换码' })
      ).not.toBeInTheDocument()
    }
    await user.tab()
    expect(input).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onRedeem).toHaveBeenCalledTimes(1)
    await user.tab()
    expect(form.getByRole('button', { name: '兑换额度' })).toHaveFocus()
  }
)
