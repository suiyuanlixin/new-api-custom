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
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { FILTER_ALL } from '../constants'
import {
  isDynamicPricingModel,
  isUnconfiguredTaskUsageModel,
} from '../lib/dynamic-price'
import { getDisplayGroupRatio } from '../lib/model-helpers'
import {
  calculateTokenPrice,
  formatPrice,
  formatRequestPrice,
} from '../lib/price'
import type { PriceType, PricingModel } from '../types'
import { CachedPriceCell } from './cached-price-cell'
import { ModelPriceCell, type ModelPriceCellOptions } from './model-price-cell'

type ComparisonRow = { id: string; label: string; values: ReactNode[] }

export function ModelComparisonTable(props: {
  models: [PricingModel, PricingModel]
  options: ModelPriceCellOptions
  selectedGroups?: [string, string]
}) {
  const { t } = useTranslation()
  // The shared price formatters read the current currency configuration.
  useSystemConfigStore((state) => state.config.currency)
  const options = props.options
  const tokenUnit = options.tokenUnit ?? 'M'
  const modelOptions = props.models.map((_, index) => ({
    ...options,
    selectedGroup:
      props.selectedGroups?.[index] ?? options.selectedGroup ?? FILTER_ALL,
  }))
  const available = props.models.map(
    (model, index) =>
      !modelOptions[index].selectedGroup ||
      modelOptions[index].selectedGroup === FILTER_ALL ||
      model.enable_groups.includes(modelOptions[index].selectedGroup)
  )
  const conditional = props.models.some(
    (model) =>
      isDynamicPricingModel(model) ||
      isUnconfiguredTaskUsageModel(model) ||
      Boolean(model.billing_plugin_variants?.length)
  )
  const rows: ComparisonRow[] = []

  if (conditional) {
    rows.push({
      id: 'pricing',
      label: t('Pricing'),
      values: props.models.map((model, index) => (
        <ModelPriceCell
          key={model.model_name}
          model={model}
          options={modelOptions[index]}
        />
      )),
    })
    rows.push({
      id: 'cache',
      label: t('Cache Read'),
      values: props.models.map((model, index) => (
        <CachedPriceCell
          key={model.model_name}
          model={model}
          options={modelOptions[index]}
        />
      )),
    })
  } else {
    const metrics: { type: PriceType | 'request'; label: string }[] = [
      { type: 'input', label: t('Input') },
      { type: 'output', label: t('Output') },
      { type: 'cache', label: t('Cache Read') },
      { type: 'create_cache', label: t('Cache Creation') },
      { type: 'image', label: t('Image Input') },
      { type: 'audio_input', label: t('Audio Input') },
      { type: 'audio_output', label: t('Audio Output') },
      { type: 'request', label: t('Per-request') },
    ]
    for (const metric of metrics) {
      const prices = props.models.map((model, index) => {
        if (!available[index]) return null
        if ((metric.type === 'request') !== (model.quota_type === 1)) {
          return null
        }
        const selectedGroup = modelOptions[index].selectedGroup
        const ratio = getDisplayGroupRatio(model, selectedGroup)
        const price =
          metric.type === 'request'
            ? (model.model_price ?? Number.NaN) * ratio
            : calculateTokenPrice(model, metric.type, ratio)
        if (!Number.isFinite(price) || price < 0) return null
        const formatted =
          metric.type === 'request'
            ? formatRequestPrice(
                model,
                options.showRechargePrice,
                options.priceRate,
                options.usdExchangeRate,
                selectedGroup
              )
            : formatPrice(
                model,
                metric.type,
                tokenUnit,
                options.showRechargePrice,
                options.priceRate,
                options.usdExchangeRate,
                selectedGroup
              )
        return { price, formatted }
      })
      if (prices.every((price) => price === null)) continue
      rows.push({
        id: metric.type,
        label: metric.label,
        values: prices.map((price, index) => {
          if (!price) {
            return (
              <span
                key={props.models[index].model_name}
                aria-label={t('Not available')}
              >
                —
              </span>
            )
          }
          const other = prices[1 - index]
          const lower = other != null && price.price < other.price
          return (
            <div
              key={props.models[index].model_name}
              className='flex flex-wrap items-baseline gap-2'
            >
              <span className='font-mono font-semibold tabular-nums'>
                {price.formatted}
              </span>
              <span className='text-muted-foreground text-xs'>
                /{' '}
                {metric.type === 'request'
                  ? t('request')
                  : t('{{unit}} tokens', {
                      unit: tokenUnit === 'K' ? '1K' : '1M',
                    })}
              </span>
              {lower && <Badge variant='secondary'>{t('Lower price')}</Badge>}
            </div>
          )
        }),
      })
    }
    if (rows.length === 0) {
      rows.push({
        id: 'unset',
        label: t('Pricing'),
        values: props.models.map((model) => (
          <span key={model.model_name}>{t('Unset price')}</span>
        )),
      })
    }
  }

  rows.push({
    id: 'endpoints',
    label: t('Endpoints'),
    values: props.models.map((model) => (
      <span key={model.model_name} className='break-words whitespace-normal'>
        {model.supported_endpoint_types?.join(', ') || '—'}
      </span>
    )),
  })

  return (
    <div className='space-y-3'>
      {conditional && (
        <p className='text-muted-foreground text-sm'>
          {t(
            'Conditional prices depend on usage, provider, and billing rules. Open model details for the full pricing breakdown.'
          )}
        </p>
      )}
      <StaticDataTable
        tableProps={{ 'aria-label': t('Model price comparison') }}
        tableClassName='min-w-[600px] table-fixed'
        columns={[
          {
            id: 'metric',
            header: t('Comparison item'),
            className: 'w-36',
            cell: (row: ComparisonRow) => (
              <span className='text-muted-foreground whitespace-normal'>
                {row.label}
              </span>
            ),
          },
          ...props.models.map((model, index) => ({
            id: `model-${index}`,
            header: (
              <span className='font-mono break-all whitespace-normal'>
                {model.model_name}
                {props.selectedGroups && (
                  <span className='text-muted-foreground mt-1 block text-xs font-normal'>
                    {props.selectedGroups[index] === FILTER_ALL
                      ? t('All Groups')
                      : props.selectedGroups[index]}
                  </span>
                )}
              </span>
            ),
            cellClassName: 'align-top whitespace-normal',
            cell: (row: ComparisonRow) => {
              if (
                !available[index] &&
                row.id !== 'groups' &&
                row.id !== 'endpoints'
              ) {
                return (
                  <span className='text-muted-foreground'>
                    {t('Unavailable in this group')}
                  </span>
                )
              }
              return row.values[index]
            },
          })),
        ]}
        data={rows}
        getRowKey={(row) => row.id}
      />
      <p className='text-muted-foreground text-xs'>
        {t(
          'A dash means that this price item is not available. Only prices with the same billing unit are highlighted.'
        )}
      </p>
    </div>
  )
}
