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
import type {
  BillingUsageSchema,
  PriceType,
  PricingModel,
  TokenUnit,
} from '../types'
import {
  BILLING_PRICING_VARS,
  CLAUDE_CACHE_CREATION_1H_MULTIPLIER,
  OPENAI_CACHE_CREATION_12H_MULTIPLIER,
  type ParsedTaskTier,
  type ParsedTier,
} from './billing-expr'
import { compileBillingExpression } from './billing-expression/parser'
import {
  getDynamicPriceEntries,
  getDynamicPricingSummary,
  getDynamicPricingTiers,
  isUnconfiguredTaskUsageModel,
  formatDynamicUnitPrice,
  formatTaskUsageUnitPrice,
  type DynamicPriceEntry,
  type DynamicPricingTier,
} from './dynamic-price'
import { getDisplayGroupRatio } from './model-helpers'
import { withPluginPricing } from './plugin-pricing'
import { calculateTokenPrice } from './price'
import { evalExprLocally, type ExtraTokenValues } from './tier-expr'

export type ComparisonPriceOptions = {
  tokenUnit?: TokenUnit
  selectedGroup?: string
  showRechargePrice?: boolean
  priceRate?: number
  usdExchangeRate?: number
}

export type ComparisonPrice = {
  key: string
  label: string
  description?: DynamicPriceEntry['description']
  schemaLabel?: boolean
  unit: string
  unitLabel?: DynamicPriceEntry['unitLabel']
  min: number
  max: number
  formatted: string
  comparable: boolean
  cases?: ComparisonPriceCase[]
}

export type ComparisonPriceCase = {
  formatted: string
  conditionText?: string
  taskTier?: ParsedTaskTier
  usageSchema?: BillingUsageSchema
  provider?: string
  requestRules?: { condition: string; multiplier: number }[]
}

function getComparisonTierCondition(
  tiers: DynamicPricingTier[],
  index: number
): string | undefined {
  const tier = tiers[index] as ParsedTier
  if (tier.conditionText) return tier.conditionText
  const inverse = { '<': '>=', '<=': '>', '>': '<=', '>=': '<' }
  const conditions = tiers.slice(0, index).flatMap((previous) => {
    const tokenTier = previous as ParsedTier
    if (!tokenTier.conditions.length || tokenTier.conditionText) return []
    return [
      `(${tokenTier.conditions.map((condition) => `${condition.var} ${inverse[condition.op]} ${condition.value}`).join(' || ')})`,
    ]
  })
  if (tier.conditions.length) {
    conditions.push(
      tier.conditions
        .map(
          (condition) => `${condition.var} ${condition.op} ${condition.value}`
        )
        .join(' && ')
    )
  }
  return conditions.join(' && ') || undefined
}

const LEGACY_COMPARISON_FIELDS: {
  type: PriceType
  variable: string
  field: string
  label: string
}[] = [
  { type: 'input', variable: 'p', field: 'inputPrice', label: 'Input' },
  { type: 'output', variable: 'c', field: 'outputPrice', label: 'Output' },
  {
    type: 'cache',
    variable: 'cr',
    field: 'cacheReadPrice',
    label: 'Cache Read',
  },
  {
    type: 'create_cache',
    variable: 'cc',
    field: 'cacheCreatePrice',
    label: 'Cache Write',
  },
  { type: 'image', variable: 'img', field: 'imagePrice', label: 'Image In' },
  {
    type: 'audio_input',
    variable: 'ai',
    field: 'audioInputPrice',
    label: 'Audio In',
  },
  {
    type: 'audio_output',
    variable: 'ao',
    field: 'audioOutputPrice',
    label: 'Audio Out',
  },
]

function getLegacyComparisonEntries(model: PricingModel): DynamicPriceEntry[] {
  const entries: DynamicPriceEntry[] = LEGACY_COMPARISON_FIELDS.flatMap(
    (field) => {
      const value = calculateTokenPrice(model, field.type, 1)
      if (!Number.isFinite(value) || value < 0) return []
      return [
        {
          key: field.variable,
          field: field.field,
          label: field.label,
          shortLabel: field.label,
          labelKind: 'i18n',
          value,
          formatted: '',
          unit: 'token',
        },
      ]
    }
  )
  const cache = entries.find((entry) => entry.key === 'cc')
  if (cache && /claude/i.test(model.model_name)) {
    cache.label = 'Cache Write (5m)'
    cache.shortLabel = 'Cache Write (5m)'
    entries.push({
      ...cache,
      key: 'cc1h',
      field: 'cacheCreate1hPrice',
      label: 'Cache Write (1h)',
      shortLabel: 'Cache Write (1h)',
      value: (cache.value * 6) / 3.75,
    })
  }
  if (cache && /gpt/i.test(model.model_name)) {
    cache.label = 'Cache Write (30m)'
    cache.shortLabel = 'Cache Write (30m)'
    entries.push({
      ...cache,
      key: 'cc12h',
      field: 'cacheCreate12hPrice',
      label: 'Cache Write (12h)',
      shortLabel: 'Cache Write (12h)',
      value: cache.value * 2,
    })
  }
  return entries
}

/** Resolve all configured price items, including items only present in later tiers. */
export function getComparisonPrices(
  model: PricingModel,
  options: ComparisonPriceOptions
): { entries: ComparisonPrice[]; notice?: string } {
  if (
    options.selectedGroup &&
    options.selectedGroup !== 'all' &&
    !model.enable_groups.includes(options.selectedGroup)
  ) {
    return { entries: [], notice: 'Unavailable in this group' }
  }
  if (model.billing_plugin_variants?.length) {
    const providers = model.billing_plugin_variants.map((variant) => {
      const prices = getComparisonPrices(
        withPluginPricing(model, variant),
        options
      )
      return {
        ...prices,
        entries: prices.entries.map((entry) => ({
          ...entry,
          cases: (entry.cases ?? [{ formatted: entry.formatted }]).map(
            (item) => ({ ...item, provider: variant.plugin_name })
          ),
        })),
      }
    })
    const entries = mergeComparisonPrices(
      providers.flatMap((provider) => provider.entries)
    )
    return {
      entries: entries.map((entry) => ({ ...entry, comparable: false })),
      notice: providers.some((provider) => provider.notice)
        ? 'Not configured for some providers'
        : 'Conditional prices depend on usage, provider, and billing rules. Open model details for the full pricing breakdown.',
    }
  }
  if (
    isUnconfiguredTaskUsageModel(model) ||
    (model.billing_mode === 'tiered_expr' && !model.billing_expr?.trim())
  ) {
    return { entries: [], notice: 'Not configured' }
  }
  const multiplier = getDisplayGroupRatio(model, options.selectedGroup)
  const recharge = options.showRechargePrice
    ? (options.priceRate ?? 1) / (options.usdExchangeRate ?? 1)
    : 1
  const displayOptions = {
    ...options,
    tokenUnit: options.tokenUnit ?? 'M',
    groupRatioMultiplier: multiplier,
  }
  const summary = getDynamicPricingSummary(model, displayOptions)
  let entries: (DynamicPriceEntry & {
    comparisonCase?: Omit<ComparisonPriceCase, 'formatted'>
  })[]
  let conditional = false
  if (summary) {
    if (summary.isSpecialExpression) {
      return { entries: [], notice: 'Special billing expression' }
    }
    const tiers = getDynamicPricingTiers(model)
    const compiled = compileBillingExpression(model.billing_expr ?? '')
    const requestRules =
      compiled.status === 'ready'
        ? compiled.requestRules.map((rule) => ({
            condition: rule.cond,
            multiplier: rule.multiplier,
          }))
        : []
    conditional = tiers.length > 1 || summary.hasRequestRules
    entries = tiers.flatMap((tier, index) => {
      const tierEntries = getDynamicPriceEntries(tier, {
        ...displayOptions,
        usageSchema: model.billing_usage_schema,
      })
      if (
        'cacheReadPrice' in tier &&
        typeof tier.cacheReadPrice === 'number' &&
        !tierEntries.some((entry) => entry.key === 'cr')
      ) {
        tierEntries.push({
          key: 'cr',
          field: 'cacheReadPrice',
          label: 'Cache Read',
          shortLabel: 'Cache Read',
          labelKind: 'i18n',
          value: tier.cacheReadPrice,
          formatted: '',
          unit: 'token',
        })
      }
      return tierEntries.map((entry) => ({
        ...entry,
        comparisonCase: conditional
          ? {
              ...('unitPrices' in tier
                ? {
                    taskTier: tier as ParsedTaskTier,
                    usageSchema: model.billing_usage_schema,
                  }
                : { conditionText: getComparisonTierCondition(tiers, index) }),
              requestRules,
            }
          : undefined,
      }))
    })
  } else if (model.quota_type === 1) {
    entries = Number.isFinite(model.model_price)
      ? [
          {
            key: 'fixed',
            field: 'fixedPrice',
            label: 'Per-request',
            shortLabel: 'Per-request',
            labelKind: 'i18n',
            value: model.model_price ?? 0,
            formatted: '',
            unit: 'request',
          },
        ]
      : []
  } else {
    entries = getLegacyComparisonEntries(model)
  }
  const prices = entries
    .filter((entry) => Number.isFinite(entry.value) && entry.value >= 0)
    .map((entry): ComparisonPrice => {
      const token = entry.unit === 'token'
      const divisor = token && displayOptions.tokenUnit === 'K' ? 1000 : 1
      const value = (entry.value * multiplier * recharge) / divisor
      const format = token ? formatDynamicUnitPrice : formatTaskUsageUnitPrice
      return {
        key: `${entry.labelKind === 'schema' ? 'usage:' : ''}${entry.field}:${entry.unit}:${entry.field === 'cacheCreatePrice' ? entry.shortLabel : ''}:${JSON.stringify(entry.unitLabel ?? '')}`,
        label: entry.shortLabel,
        description: entry.description,
        schemaLabel: entry.labelKind === 'schema',
        unit: token
          ? `${displayOptions.tokenUnit === 'K' ? '1K' : '1M'} tokens`
          : entry.unit,
        unitLabel: entry.unitLabel,
        min: value,
        max: value,
        formatted: format(entry.value, displayOptions),
        comparable: !conditional,
        cases: entry.comparisonCase
          ? [
              {
                ...entry.comparisonCase,
                formatted: format(entry.value, displayOptions),
              },
            ]
          : undefined,
      }
    })
  return {
    entries: mergeComparisonPrices(prices),
    notice: conditional
      ? 'Conditional prices depend on usage, provider, and billing rules. Open model details for the full pricing breakdown.'
      : undefined,
  }
}

function mergeComparisonPrices(prices: ComparisonPrice[]): ComparisonPrice[] {
  const merged = new Map<string, ComparisonPrice>()
  for (const price of prices) {
    const previous = merged.get(price.key)
    if (!previous) {
      merged.set(price.key, { ...price })
      continue
    }
    if (price.min < previous.min) {
      previous.formatted = `${price.formatted.split(' – ')[0]} – ${previous.formatted.split(' – ').at(-1)}`
    }
    if (price.max > previous.max) {
      previous.formatted = `${previous.formatted.split(' – ')[0]} – ${price.formatted.split(' – ').at(-1)}`
    }
    previous.min = Math.min(previous.min, price.min)
    previous.max = Math.max(previous.max, price.max)
    previous.comparable =
      previous.comparable && price.comparable && previous.min === previous.max
    if (price.cases) {
      previous.cases = [...(previous.cases ?? []), ...price.cases]
    }
  }
  return [...merged.values()]
}

/** The estimator uses the same expression evaluator and token normalization as model pricing. */
export function getComparisonExpression(model: PricingModel): string | null {
  if (
    model.billing_plugin_variants?.length ||
    isUnconfiguredTaskUsageModel(model) ||
    Object.keys(model.billing_usage_schema ?? {}).length
  ) {
    return null
  }
  if (model.billing_mode === 'tiered_expr') {
    return model.billing_expr?.trim() || null
  }
  if (model.quota_type === 1) {
    return Number.isFinite(model.model_price) && (model.model_price ?? -1) >= 0
      ? `tier("request", fixed(${model.model_price}))`
      : null
  }
  const terms = getLegacyComparisonEntries(model).map(
    (entry) => `${entry.key} * ${entry.value}`
  )
  return terms.length &&
    Number.isFinite(model.model_ratio) &&
    Number.isFinite(model.completion_ratio)
    ? terms.join(' + ')
    : null
}

export function estimateComparisonCost(
  model: PricingModel,
  prompt: number,
  completion: number,
  extras: ExtraTokenValues,
  options: ComparisonPriceOptions,
  now?: Date,
  fullLength?: number
): { cost?: number; tier?: string; error?: string } {
  const expression = getComparisonExpression(model)
  if (!expression) {
    return { error: 'Token estimation is not available for this billing mode.' }
  }
  if (
    [prompt, completion, ...Object.values(extras)].some(
      (value) => !Number.isSafeInteger(value) || value < 0 || value > 2147483647
    ) ||
    (fullLength !== undefined &&
      (!Number.isSafeInteger(fullLength) ||
        fullLength < 0 ||
        fullLength > 2147483647))
  ) {
    return { error: 'Enter valid token counts between 0 and 2147483647.' }
  }
  if (
    options.selectedGroup &&
    options.selectedGroup !== 'all' &&
    !model.enable_groups.includes(options.selectedGroup)
  ) {
    return { error: 'Unavailable in this group' }
  }
  const compiled = compileBillingExpression(expression)
  if (compiled.status !== 'ready') {
    return { error: 'Unable to estimate this price.' }
  }
  const normalizedExtras = { ...extras }
  let input = prompt
  let output = completion
  if (!compiled.variables.has('img_cr')) {
    if (compiled.variables.has('cr')) {
      normalizedExtras.cacheReadTokens += extras.imageCacheTokens
    } else if (compiled.variables.has('img')) {
      normalizedExtras.imageTokens += extras.imageCacheTokens
    } else input += extras.imageCacheTokens
    normalizedExtras.imageCacheTokens = 0
  }
  for (const [key, count] of [
    ['cr', normalizedExtras.cacheReadTokens],
    ['img', normalizedExtras.imageTokens],
    ['ai', normalizedExtras.audioInputTokens],
    ['cc', normalizedExtras.cacheCreateTokens],
  ] as const) {
    if (!compiled.variables.has(key)) input += count
  }
  if (!compiled.variables.has('cc')) {
    if (!compiled.variables.has('cc1h')) {
      input += extras.cacheCreate1hTokens * CLAUDE_CACHE_CREATION_1H_MULTIPLIER
    }
    if (!compiled.variables.has('cc12h')) {
      input +=
        extras.cacheCreate12hTokens * OPENAI_CACHE_CREATION_12H_MULTIPLIER
    }
  }
  if (!compiled.variables.has('ao')) {
    output += normalizedExtras.audioOutputTokens
  }
  if (!compiled.variables.has('img_o')) {
    output += normalizedExtras.imageOutputTokens
  }
  // Keep context length independent of how each model prices the same usage.
  const contextLength =
    fullLength ??
    prompt +
      extras.cacheReadTokens +
      extras.imageCacheTokens +
      extras.imageTokens +
      extras.audioInputTokens +
      extras.cacheCreateTokens +
      extras.cacheCreate1hTokens +
      extras.cacheCreate12hTokens
  if (!Number.isSafeInteger(contextLength) || contextLength > 2147483647) {
    return { error: 'Enter valid token counts between 0 and 2147483647.' }
  }
  const result = evalExprLocally(expression, input, output, normalizedExtras, {
    now,
    tokens: { len: contextLength },
  })
  if (result.error) {
    return {
      error: 'Additional request context is required to estimate this price.',
    }
  }
  const cost =
    (result.cost / 1000000) *
    getDisplayGroupRatio(model, options.selectedGroup) *
    (options.showRechargePrice
      ? (options.priceRate ?? 1) / (options.usdExchangeRate ?? 1)
      : 1)
  if (!Number.isFinite(cost) || cost < 0) {
    return { error: 'Unable to estimate this price.' }
  }
  return { cost, tier: result.matchedTier }
}

export const COMPARISON_TOKEN_FIELDS = BILLING_PRICING_VARS.filter(
  (variable) => variable.field && variable.key !== 'p' && variable.key !== 'c'
)
