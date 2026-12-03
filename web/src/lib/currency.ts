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
/** Site balances and prices use points: one point is one existing base billing unit.
 * Raw quota is divided by quotaPerUnit exactly once. Explicit display conversions
 * are presentation only. Never use the point label for a payment or ISO currency.
 */
import i18next from 'i18next'

import {
  useSystemConfigStore,
  DEFAULT_CURRENCY_CONFIG,
  type CurrencyConfig,
  type CurrencyDisplayType,
} from '@/stores/system-config-store'

type TranslateUnit = (key: string) => string

// Display glyph, not an ISO currency code or a change to the stored USD unit.
export const POINTS_SYMBOL = 'Ⓟ'

export function getPointsUnit(t: TranslateUnit = i18next.t) {
  return {
    kind: 'points',
    label: t('Points'),
    symbol: POINTS_SYMBOL,
    exchangeRate: 1,
  } as const
}

/** Prices with a fixed display format use the same prefix as the original dollar price. */
export function formatBaseBillingAmount(amount: number | string): string {
  return `${POINTS_SYMBOL}${amount}`
}

/** Normalize old structured quota values for display without rewriting stored messages. */
export function normalizeQuotaText(value: string) {
  const match =
    /^(?:(\$\/￥|＄|\$)(-?\d+(?:\.\d+)?)|(-?\d+(?:\.\d+)?) pts)$/.exec(value)
  if (!match || (match[1] === '$' && getConfig().quotaDisplayType !== 'USD')) {
    return value
  }
  return formatBaseBillingAmount(match[2] ?? match[3])
}

/** Only quota parameters are display units. Never rewrite payment amounts, IDs or user text. */
export function normalizeQuotaParams(
  params: Record<string, unknown> | undefined,
  messageKey?: string
) {
  if (!params) return params
  let result = params
  const keys = ['quota', 'charged_quota']
  if (messageKey === 'Minimum transfer quota is {{min}}!') {
    keys.push('min')
  }
  if (messageKey === 'Quota value exceeds valid range, maximum is {{max}}') {
    keys.push('max')
  }
  for (const key of keys) {
    const value = params[key]
    if (typeof value !== 'string') continue
    const normalized = normalizeQuotaText(value)
    if (normalized === value) continue
    if (result === params) result = { ...params }
    result[key] = normalized
  }
  return result
}

export interface CurrencyFormatOptions {
  /** Fraction digits to use when |value| >= 1 */
  digitsLarge?: number
  /** Fraction digits to use when |value| < 1 */
  digitsSmall?: number
  /** Whether to abbreviate thousands with k suffix */
  abbreviate?: boolean
  /** Minimal absolute value to display when rounding would produce zero */
  minimumNonZero?: number
  /**
   * Use locale-aware compact notation for large values, retaining the display unit.
   */
  compact?: boolean
  /** Whether to include the currency/custom symbol. Token displays are unchanged. */
  showSymbol?: boolean
  /** Locale used for number formatting (defaults to the runtime locale) */
  locale?: Intl.LocalesArgument | undefined
  /** Optional translator from the current UI provider. */
  t?: TranslateUnit
}

type ResolvedCurrencyFormatOptions = Omit<
  Required<CurrencyFormatOptions>,
  'locale' | 't'
> & {
  locale: Intl.LocalesArgument | undefined
}

type DisplayMeta =
  | ReturnType<typeof getPointsUnit>
  | {
      kind: 'currency'
      symbol: string
      currencyCode: string
      exchangeRate: number
    }
  | {
      kind: 'custom'
      symbol: string
      exchangeRate: number
    }
  | {
      kind: 'tokens'
      /** Raw accounting units per point */
      quotaPerUnit: number
    }

const DEFAULT_FORMAT_OPTIONS: ResolvedCurrencyFormatOptions = {
  digitsLarge: 2,
  digitsSmall: 4,
  abbreviate: true,
  minimumNonZero: 0,
  compact: false,
  showSymbol: true,
  locale: undefined,
}

const DISPLAY_TYPE_VALUES = ['USD', 'CNY', 'TOKENS', 'CUSTOM'] as const
type DisplayTypeLiteral = (typeof DISPLAY_TYPE_VALUES)[number]

export function isCurrencyDisplayType(
  value: unknown
): value is CurrencyDisplayType {
  return (
    typeof value === 'string' &&
    DISPLAY_TYPE_VALUES.includes(value as DisplayTypeLiteral)
  )
}

export function parseCurrencyDisplayType(
  value: unknown,
  fallback: CurrencyDisplayType = 'USD'
): CurrencyDisplayType {
  return isCurrencyDisplayType(value) ? value : fallback
}

function getConfig(): CurrencyConfig {
  const { config } = useSystemConfigStore.getState()
  const currency = config?.currency ?? DEFAULT_CURRENCY_CONFIG
  return {
    ...DEFAULT_CURRENCY_CONFIG,
    ...currency,
    quotaPerUnit:
      currency?.quotaPerUnit && currency.quotaPerUnit > 0
        ? currency.quotaPerUnit
        : DEFAULT_CURRENCY_CONFIG.quotaPerUnit,
    usdExchangeRate:
      currency?.usdExchangeRate && currency.usdExchangeRate > 0
        ? currency.usdExchangeRate
        : DEFAULT_CURRENCY_CONFIG.usdExchangeRate,
    customCurrencyExchangeRate:
      currency?.customCurrencyExchangeRate &&
      currency.customCurrencyExchangeRate > 0
        ? currency.customCurrencyExchangeRate
        : DEFAULT_CURRENCY_CONFIG.customCurrencyExchangeRate,
    customCurrencySymbol:
      currency?.customCurrencySymbol?.trim() ||
      DEFAULT_CURRENCY_CONFIG.customCurrencySymbol,
  }
}

function getDisplayMeta(config: CurrencyConfig, t: TranslateUnit): DisplayMeta {
  switch (config.quotaDisplayType) {
    case 'CNY':
      return {
        kind: 'currency',
        symbol: '¥',
        currencyCode: 'CNY',
        exchangeRate: config.usdExchangeRate,
      }
    case 'CUSTOM':
      return {
        kind: 'custom',
        symbol: config.customCurrencySymbol,
        exchangeRate: config.customCurrencyExchangeRate,
      }
    case 'TOKENS':
      return {
        kind: 'tokens',
        quotaPerUnit: config.quotaPerUnit,
      }
    case 'USD':
    default:
      return getPointsUnit(t)
  }
}

function mergeOptions(
  options?: CurrencyFormatOptions
): ResolvedCurrencyFormatOptions {
  if (!options) return DEFAULT_FORMAT_OPTIONS
  return {
    digitsLarge: options.digitsLarge ?? DEFAULT_FORMAT_OPTIONS.digitsLarge,
    digitsSmall: options.digitsSmall ?? DEFAULT_FORMAT_OPTIONS.digitsSmall,
    abbreviate: options.abbreviate ?? DEFAULT_FORMAT_OPTIONS.abbreviate,
    minimumNonZero:
      options.minimumNonZero ?? DEFAULT_FORMAT_OPTIONS.minimumNonZero,
    compact: options.compact ?? DEFAULT_FORMAT_OPTIONS.compact,
    showSymbol: options.showSymbol ?? DEFAULT_FORMAT_OPTIONS.showSymbol,
    locale: options.locale ?? DEFAULT_FORMAT_OPTIONS.locale,
  }
}

function getFractionDigits(
  value: number,
  digitsLarge: number,
  digitsSmall: number
): number {
  return Math.abs(value) >= 1 ? digitsLarge : digitsSmall
}

/** Return the configured fraction digits for a plain currency value. */
export function getCurrencyFractionDigits(
  value: number,
  options?: CurrencyFormatOptions
): number {
  const merged = mergeOptions(options)
  return getFractionDigits(value, merged.digitsLarge, merged.digitsSmall)
}

function removeTrailingZeros(str: string): string {
  if (!str.includes('.')) return str
  return str.replace(/(\.[0-9]*?)0+$/, '$1').replace(/\.$/, '')
}

function formatNumberWithSuffix(
  value: number,
  digitsLarge: number,
  digitsSmall: number,
  abbreviate: boolean
): string {
  const abs = Math.abs(value)
  if (abbreviate && abs >= 1000) {
    const result = value / 1000
    return `${removeTrailingZeros(result.toFixed(1))}k`
  }

  const digits = getFractionDigits(value, digitsLarge, digitsSmall)
  return removeTrailingZeros(value.toFixed(digits))
}

function adjustForMinimum(
  value: number,
  digits: number,
  minimumNonZero: number
): number {
  if (value === 0) return value

  const threshold = minimumNonZero > 0 ? minimumNonZero : Math.pow(10, -digits)
  const abs = Math.abs(value)
  if (abs > 0 && abs < threshold) {
    return value > 0 ? threshold : -threshold
  }
  return value
}

function formatCurrencyValue(
  value: number,
  options: ResolvedCurrencyFormatOptions,
  meta: DisplayMeta
): string {
  if (meta.kind === 'tokens') {
    if (options.compact) {
      return new Intl.NumberFormat(options.locale, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(value)
    }
    return formatNumberWithSuffix(
      value,
      options.digitsLarge,
      options.digitsSmall,
      options.abbreviate
    )
  }

  const digits = getFractionDigits(
    value,
    options.digitsLarge,
    options.digitsSmall
  )
  const adjustedValue = adjustForMinimum(value, digits, options.minimumNonZero)

  const numberOptions: Intl.NumberFormatOptions = {
    notation: options.compact ? 'compact' : 'standard',
    minimumFractionDigits: 0,
    maximumFractionDigits: options.compact ? 1 : digits,
  }
  if (
    options.showSymbol &&
    (meta.kind === 'currency' || meta.kind === 'points')
  ) {
    // Use the original currency layout (sign, spacing, locale and compact notation).
    // USD is only the formatting template for points, never the payment currency.
    const formatter = new Intl.NumberFormat(options.locale, {
      ...numberOptions,
      style: 'currency',
      currency: meta.kind === 'points' ? 'USD' : meta.currencyCode,
      currencyDisplay: 'narrowSymbol',
    })
    if (meta.kind === 'currency') return formatter.format(adjustedValue)
    return formatter
      .formatToParts(adjustedValue)
      .map((part) => (part.type === 'currency' ? meta.symbol : part.value))
      .join('')
  }
  const decimal = new Intl.NumberFormat(options.locale, numberOptions).format(
    adjustedValue
  )
  return options.showSymbol && meta.kind === 'custom'
    ? `${meta.symbol} ${decimal}`
    : decimal
}

/**
 * Get the current currency configuration and display metadata.
 *
 * @returns Object containing config and display metadata
 *
 * @internal
 * This is primarily for internal use. Most consumers should use the
 * higher-level formatting functions instead.
 */
export function getCurrencyDisplay(t: TranslateUnit = i18next.t) {
  const config = getConfig()
  const meta = getDisplayMeta(config, t)
  return { config, meta }
}

/** Convert a base-unit balance to the configured display unit. */
export function formatCurrencyFromUSD(
  amountUSD: number | null | undefined,
  options?: CurrencyFormatOptions
): string {
  if (amountUSD == null || Number.isNaN(amountUSD)) return '-'

  const { config, meta } = getCurrencyDisplay(options?.t)
  const merged = mergeOptions(options)

  if (meta.kind === 'tokens') {
    const tokens = amountUSD * config.quotaPerUnit
    if (merged.compact) {
      return new Intl.NumberFormat(merged.locale, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(tokens)
    }
    return formatNumberWithSuffix(
      tokens,
      0,
      merged.digitsSmall,
      merged.abbreviate
    )
  }

  const value = amountUSD * meta.exchangeRate

  return formatCurrencyValue(value, merged, meta)
}

/** Format a unit price. Even raw quota mode quotes prices in points, not tokens. */
export function formatBillingCurrencyFromUSD(
  amountUSD: number | null | undefined,
  options?: CurrencyFormatOptions
): string {
  if (amountUSD == null || Number.isNaN(amountUSD)) return '-'

  const { meta } = getCurrencyDisplay(options?.t)
  const unit = meta.kind === 'tokens' ? getPointsUnit(options?.t) : meta
  return formatCurrencyValue(
    amountUSD * unit.exchangeRate,
    mergeOptions(options),
    unit
  )
}

/** Convert raw accounting quota to the configured display unit. */
export function formatQuotaWithCurrency(
  quota: number | null | undefined,
  options?: CurrencyFormatOptions
): string {
  if (quota == null || Number.isNaN(quota)) return '-'

  const config = getConfig()
  const amountUSD = quota / config.quotaPerUnit
  return formatCurrencyFromUSD(amountUSD, options)
}

/** Human-readable unit for balance inputs and column headings. */
export function getCurrencyLabel(t: TranslateUnit = i18next.t): string {
  const { meta } = getCurrencyDisplay(t)
  switch (meta.kind) {
    case 'points':
      return meta.label
    case 'currency':
      return meta.currencyCode
    case 'custom':
      return meta.symbol
    case 'tokens':
      return 'Tokens'
  }
}

/** False only for the legacy raw quota display. */
export function isCurrencyDisplayEnabled(): boolean {
  const { meta } = getCurrencyDisplay()
  return meta.kind !== 'tokens'
}
