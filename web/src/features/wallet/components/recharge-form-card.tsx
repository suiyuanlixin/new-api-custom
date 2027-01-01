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
import {
  ArrowUpRight,
  Loader2,
  Receipt,
  Ticket,
  WalletCards,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { TitledCard } from '@/components/ui/titled-card'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { getCurrencyDisplay } from '@/lib/currency'

import {
  formatCurrency,
  getDiscountLabel,
  formatTopupCredit,
  getPaymentIcon,
  getMinTopupAmount,
  calculatePresetPricing,
} from '../lib'
import type {
  PaymentMethod,
  PresetAmount,
  TopupInfo,
  CreemProduct,
  WaffoPayMethod,
} from '../types'
import { CreemProductsSection } from './creem-products-section'

const redemptionSectionLayout =
  '@container/redemption rounded-tile bg-accent grid min-w-0 gap-3 p-3 sm:p-4 @min-[46rem]/recharge:grid-cols-[auto_minmax(0,1fr)] @min-[46rem]/recharge:items-center @min-[46rem]/recharge:gap-5'
const redemptionControlsLayout =
  'grid min-w-0 gap-2 @min-[17rem]/redemption:grid-cols-[minmax(0,1fr)_auto]'
const presetGrid =
  'grid grid-cols-2 gap-2 @min-[30rem]/recharge:grid-cols-4 @min-[30rem]/recharge:gap-3'
const paymentGrid =
  'grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2.5 @min-[30rem]/recharge:gap-3'

function PaymentMethodButton(props: {
  name: string
  icon: ReactNode
  loading: boolean
  busy: boolean
  minimum?: number
  onSelect: () => void
}) {
  const { t } = useTranslation()
  const reason =
    props.minimum === undefined
      ? undefined
      : t('Minimum topup amount: {{amount}}', { amount: props.minimum })
  const button = (
    <Button
      variant='outline'
      onClick={props.onSelect}
      disabled={props.minimum !== undefined || props.busy}
      title={reason}
      aria-label={reason ? `${props.name}. ${reason}` : props.name}
      className='h-auto min-h-14 min-w-0 gap-2.5 px-4 py-3 text-start'
    >
      {props.loading ? (
        <Loader2 aria-hidden className='size-5 animate-spin' />
      ) : (
        props.icon
      )}
      <span className='flex min-w-0 flex-col items-start gap-0.5'>
        <span className='max-w-full truncate'>{props.name}</span>
        {props.minimum !== undefined && (
          <span className='text-muted-foreground max-w-full text-xs font-normal wrap-anywhere whitespace-normal'>
            {t('Minimum:')} {props.minimum}
          </span>
        )}
      </span>
    </Button>
  )
  if (!reason) return button

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger render={button} />
        <TooltipContent>{reason}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

interface RechargeFormCardProps {
  topupInfo: TopupInfo | null
  presetAmounts: PresetAmount[]
  selectedPreset: number | null
  onSelectPreset: (preset: PresetAmount) => void
  topupAmount: number
  onTopupAmountChange: (amount: number) => void
  paymentAmount: number
  calculating: boolean
  onPaymentMethodSelect: (method: PaymentMethod) => void
  paymentLoading: string | null
  redemptionCode: string
  onRedemptionCodeChange: (code: string) => void
  onRedeem: () => void
  redeeming: boolean
  topupLink?: string
  loading?: boolean
  priceRatio?: number
  onOpenBilling?: () => void
  creemProducts?: CreemProduct[]
  enableCreemTopup?: boolean
  onCreemProductSelect?: (product: CreemProduct) => void
  enableWaffoTopup?: boolean
  waffoPayMethods?: WaffoPayMethod[]
  waffoMinTopup?: number
  onWaffoMethodSelect?: (method: WaffoPayMethod, index: number) => void
  enableWaffoPancakeTopup?: boolean
}

export function RechargeFormCard({
  topupInfo,
  presetAmounts,
  selectedPreset,
  onSelectPreset,
  topupAmount,
  onTopupAmountChange,
  paymentAmount,
  calculating,
  onPaymentMethodSelect,
  paymentLoading,
  redemptionCode,
  onRedemptionCodeChange,
  onRedeem,
  redeeming,
  topupLink,
  loading,
  priceRatio = 1,
  onOpenBilling,
  creemProducts,
  enableCreemTopup,
  onCreemProductSelect,
  enableWaffoTopup,
  waffoPayMethods,
  waffoMinTopup,
  onWaffoMethodSelect,
  enableWaffoPancakeTopup,
}: RechargeFormCardProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState({
    amount: topupAmount,
    text: String(topupAmount),
  })
  if (draft.amount !== topupAmount) {
    // Keep a cleared field empty when its numeric value becomes zero.
    const cleared = draft.text === '' && topupAmount === 0
    setDraft({ amount: topupAmount, text: cleared ? '' : String(topupAmount) })
  }

  const handleAmountChange = (value: string) => {
    setDraft({ amount: topupAmount, text: value })
    const numValue = Number.parseInt(value) || 0
    if (numValue >= 0) {
      onTopupAmountChange(numValue)
    }
  }

  const hasConfigurableTopup =
    topupInfo?.enable_online_topup ||
    topupInfo?.enable_stripe_topup ||
    enableWaffoTopup ||
    enableWaffoPancakeTopup
  const hasAnyTopup = hasConfigurableTopup || enableCreemTopup
  const hasStandardPaymentMethods =
    Array.isArray(topupInfo?.pay_methods) && topupInfo.pay_methods.length > 0
  const hasWaffoPaymentMethods =
    Array.isArray(waffoPayMethods) && waffoPayMethods.length > 0
  const minTopup = getMinTopupAmount(topupInfo)
  const redemptionEnabled = topupInfo?.enable_redemption !== false

  if (loading) {
    return (
      <Card data-card-hover='false' className='gap-0 overflow-hidden py-0'>
        <CardHeader className='p-3 !pb-3 sm:p-5 sm:!pb-5'>
          <Skeleton className='h-6 w-32' />
          <Skeleton className='mt-2 h-4 w-48' />
        </CardHeader>
        <CardContent className='@container/recharge grid min-w-0 gap-4 p-4 sm:gap-5 sm:p-5'>
          {/* Redemption Code Section Skeleton */}
          {redemptionEnabled && (
            <div className={redemptionSectionLayout} aria-hidden='true'>
              <div className='flex flex-wrap items-center justify-between gap-3'>
                <Skeleton className='h-3 w-24' />
                {topupLink && <Skeleton className='h-10 w-32' />}
              </div>
              <div className={redemptionControlsLayout}>
                <Skeleton className='rounded-control h-10' />
                <Skeleton className='rounded-control h-10 @min-[17rem]/redemption:w-20' />
              </div>
            </div>
          )}

          <div className='grid min-w-0 grid-cols-1 gap-4 sm:gap-5'>
            {/* Preset Amounts Skeleton */}
            <div className='space-y-3'>
              <Skeleton className='h-3 w-16' />
              <div className={presetGrid}>
                {Array.from({ length: 8 }, (_, index) => `preset-${index}`).map(
                  (key) => (
                    <Skeleton
                      key={key}
                      className='rounded-control h-16 sm:h-[72px]'
                    />
                  )
                )}
              </div>
            </div>

            {/* Custom Amount Input Skeleton */}
            <div className='space-y-3'>
              <Skeleton className='h-3 w-28' />
              <Skeleton className='h-[42px] w-full' />
            </div>

            {/* Payment Methods Skeleton */}
            <div className='space-y-3'>
              <Skeleton className='h-3 w-32' />
              <div className={paymentGrid}>
                {['primary', 'secondary', 'tertiary'].map((key) => (
                  <Skeleton key={key} className='rounded-control h-14' />
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <TitledCard
      title={t('Add Funds')}
      description={
        hasConfigurableTopup
          ? t('Choose an amount and payment method')
          : undefined
      }
      icon={<WalletCards className='h-4 w-4' />}
      iconTone='primary'
      disableHoverEffect
      action={
        onOpenBilling ? (
          <Button
            variant='outline'
            size='sm'
            onClick={onOpenBilling}
            className='w-full gap-2 sm:w-auto'
          >
            <Receipt className='h-4 w-4' />
            {t('Order History')}
          </Button>
        ) : null
      }
      contentClassName='@container/recharge grid min-w-0 grid-cols-1 gap-4 sm:gap-5'
    >
      {redemptionEnabled && (
        <div className={redemptionSectionLayout}>
          <div className='flex min-w-0 flex-wrap items-center justify-between gap-3 @min-[46rem]/recharge:gap-5'>
            <Label
              id='wallet-redemption-title'
              htmlFor='redemption-code'
              className='text-accent-foreground min-w-0 text-base leading-snug font-semibold wrap-anywhere'
            >
              <Ticket aria-hidden className='size-5 shrink-0' />
              {t('Redeem codes')}
            </Label>
            {topupLink && (
              <Button
                role='link'
                size='lg'
                className='h-auto min-h-10 w-full max-w-full gap-2 py-2 whitespace-normal @min-[17rem]/redemption:w-auto'
                render={
                  <a
                    href={topupLink}
                    target='_blank'
                    rel='noopener noreferrer'
                  />
                }
              >
                {t('Get a Redemption Code')}
                <ArrowUpRight aria-hidden />
              </Button>
            )}
          </div>
          <form
            aria-labelledby='wallet-redemption-title'
            className={redemptionControlsLayout}
            onSubmit={(event) => {
              event.preventDefault()
              if (!redeeming) onRedeem()
            }}
          >
            <Input
              id='redemption-code'
              value={redemptionCode}
              onChange={(e) => onRedemptionCodeChange(e.target.value)}
              placeholder={t('Enter your redemption code')}
              className='h-10 px-3'
            />
            <Button
              type='submit'
              variant={topupLink ? 'outline' : 'default'}
              disabled={redeeming}
              className='h-10 px-4'
            >
              {redeeming && (
                <Loader2 aria-hidden className='size-4 animate-spin' />
              )}
              {t('Redeem')}
            </Button>
          </form>
        </div>
      )}

      {/* Online Topup Section */}
      {hasAnyTopup ? (
        <div className='grid min-w-0 grid-cols-1 gap-4 sm:gap-5'>
          {hasConfigurableTopup && (
            <>
              {presetAmounts.length > 0 && (
                <div className='grid min-w-0 grid-cols-1 gap-2.5'>
                  <Label className='text-sm font-semibold'>{t('Amount')}</Label>
                  <div className={presetGrid}>
                    {presetAmounts.map((preset) => {
                      const discount =
                        preset.discount ||
                        topupInfo?.discount?.[preset.value] ||
                        1.0
                      const { actualPrice, savedAmount, hasDiscount } =
                        calculatePresetPricing(
                          preset.value,
                          priceRatio,
                          discount
                        )
                      return (
                        <Button
                          key={preset.value}
                          variant='choice'
                          aria-pressed={selectedPreset === preset.value}
                          className='h-auto min-h-16 min-w-0 flex-col items-start px-3 py-2.5 text-start wrap-anywhere whitespace-normal sm:min-h-[72px] sm:px-3'
                          onClick={() => onSelectPreset(preset)}
                        >
                          <div className='flex w-full flex-wrap items-center justify-between gap-x-1 gap-y-0.5'>
                            <div className='text-base font-semibold tabular-nums sm:text-lg'>
                              {formatTopupCredit(preset.value, t)}
                            </div>
                            {hasDiscount && (
                              <div className='text-success text-xs font-medium'>
                                {getDiscountLabel(discount, t)}
                              </div>
                            )}
                          </div>
                          <div className='text-muted-foreground mt-1.5 w-full text-xs sm:mt-2'>
                            {hasDiscount && savedAmount > 0 ? (
                              <Trans
                                t={t}
                                i18nKey='Pay {{amount}} <savings>• Save {{saved}}</savings>'
                                values={{
                                  amount: formatCurrency(actualPrice),
                                  saved: formatCurrency(savedAmount),
                                }}
                                components={{
                                  savings: <span className='text-success' />,
                                }}
                              />
                            ) : (
                              t('Pay {{amount}}', {
                                amount: formatCurrency(actualPrice),
                              })
                            )}
                          </div>
                        </Button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className='grid min-w-0 grid-cols-1 gap-2.5'>
                <Label htmlFor='topup-amount' className='text-sm font-semibold'>
                  {t('Custom Amount')} (
                  {getCurrencyDisplay(t).meta.kind === 'tokens'
                    ? t('Tokens')
                    : 'USD'}
                  )
                </Label>
                <div className='grid min-w-0 grid-cols-1 items-center gap-2 @min-[25rem]/recharge:grid-cols-[minmax(0,1fr)_minmax(10rem,0.8fr)]'>
                  <Input
                    id='topup-amount'
                    type='number'
                    value={draft.text}
                    onChange={(e) => handleAmountChange(e.target.value)}
                    min={minTopup}
                    placeholder={t('Minimum {{amount}}', { amount: minTopup })}
                    className='h-11 text-base sm:h-10 sm:text-lg'
                  />
                  <div className='bg-muted rounded-control flex min-h-10 min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2 wrap-anywhere tabular-nums'>
                    <span className='text-muted-foreground text-sm wrap-anywhere'>
                      {t('Amount to pay:')}
                    </span>
                    {calculating ? (
                      <Skeleton className='h-5 w-16' />
                    ) : (
                      <span className='text-primary text-base font-semibold'>
                        {formatCurrency(paymentAmount)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className='grid min-w-0 grid-cols-1 gap-2.5'>
                <Label className='text-sm font-semibold'>
                  {t('Payment Method')}
                </Label>
                {hasStandardPaymentMethods ? (
                  <div className={paymentGrid}>
                    {topupInfo?.pay_methods?.map((method) => {
                      const minTopup = Math.max(
                        method.min_topup || 0,
                        getMinTopupAmount(topupInfo)
                      )
                      return (
                        <PaymentMethodButton
                          key={method.type}
                          name={method.name}
                          icon={getPaymentIcon(
                            method.type,
                            'size-5 shrink-0',
                            method.icon,
                            method.name
                          )}
                          loading={paymentLoading === method.type}
                          busy={!!paymentLoading}
                          minimum={
                            minTopup > topupAmount ? minTopup : undefined
                          }
                          onSelect={() => onPaymentMethodSelect(method)}
                        />
                      )
                    })}
                  </div>
                ) : null}
                {!hasStandardPaymentMethods && !hasWaffoPaymentMethods && (
                  <Alert>
                    <AlertDescription>
                      {t(
                        'No payment methods available. Please contact administrator.'
                      )}
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              {enableWaffoTopup &&
                hasWaffoPaymentMethods &&
                onWaffoMethodSelect && (
                  <div className='grid min-w-0 grid-cols-1 gap-2.5'>
                    <Label className='text-sm font-semibold'>
                      {t('Waffo Payment')}
                    </Label>
                    <div className={paymentGrid}>
                      {waffoPayMethods?.map((method, index) => {
                        const loadingKey = `waffo-${index}`
                        const methodKey = `${method.payMethodType ?? 'unknown'}-${method.payMethodName ?? method.name}`
                        const waffoMin = waffoMinTopup || 0
                        return (
                          <PaymentMethodButton
                            key={methodKey}
                            name={method.name}
                            icon={
                              method.icon ? (
                                <img
                                  src={method.icon}
                                  alt={method.name}
                                  className='size-5 shrink-0 object-contain'
                                />
                              ) : (
                                getPaymentIcon('waffo', 'size-5 shrink-0')
                              )
                            }
                            loading={paymentLoading === loadingKey}
                            busy={!!paymentLoading}
                            minimum={
                              waffoMin > topupAmount ? waffoMin : undefined
                            }
                            onSelect={() => onWaffoMethodSelect(method, index)}
                          />
                        )
                      })}
                    </div>
                  </div>
                )}
            </>
          )}
        </div>
      ) : (
        <Alert>
          <AlertDescription>
            {t(
              'Online topup is not enabled. Please use redemption code or contact administrator.'
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Creem Products Section */}
      {enableCreemTopup &&
        Array.isArray(creemProducts) &&
        creemProducts.length > 0 &&
        onCreemProductSelect && (
          <div className='grid min-w-0 grid-cols-1 gap-2.5'>
            <Label className='text-sm font-semibold'>
              {t('Creem Payment')}
            </Label>
            <CreemProductsSection
              products={creemProducts}
              onProductSelect={onCreemProductSelect}
            />
          </div>
        )}

      {!redemptionEnabled && (
        <Alert>
          <AlertDescription>
            {t(
              'Redemption codes are disabled until the administrator confirms compliance terms.'
            )}
          </AlertDescription>
        </Alert>
      )}
    </TitledCard>
  )
}
