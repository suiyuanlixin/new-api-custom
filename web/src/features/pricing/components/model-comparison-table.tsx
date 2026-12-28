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
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { FILTER_ALL } from '../constants'
import {
  getComparisonPrices,
  type ComparisonPrice,
} from '../lib/comparison-pricing'
import { taskPriceLabel, taskUsageUnitLabel } from '../lib/task-price-display'
import type { PricingModel } from '../types'
import { ModelComparisonPriceCases } from './model-comparison-price-cases'
import type { ModelPriceCellOptions } from './model-price-cell'

type ComparisonRow = {
  id: string
  label: string
  unit: string
  prices: (ComparisonPrice | undefined)[]
}

export function ModelComparisonTable(props: {
  models: [PricingModel, PricingModel]
  options: ModelPriceCellOptions
  selectedGroups?: [string, string]
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  useSystemConfigStore((state) => state.config.currency)
  const summaries = props.models.map((model, index) =>
    getComparisonPrices(model, {
      ...props.options,
      selectedGroup:
        props.selectedGroups?.[index] ?? props.options.selectedGroup,
    })
  )
  const rows = new Map<string, ComparisonRow>()
  for (const [index, summary] of summaries.entries()) {
    for (const price of summary.entries) {
      const label = price.schemaLabel
        ? taskPriceLabel(price.description, price.label, i18n.language)
        : t(price.label)
      let unit = price.unit
      if (unit.endsWith(' tokens')) {
        unit = t('{{unit}} tokens', { unit: unit.split(' ')[0] })
      } else {
        unit = taskUsageUnitLabel(
          { unit: price.unit, unitLabel: price.unitLabel },
          i18n.language,
          t(price.unit)
        )
      }
      const row = rows.get(price.key) ?? {
        id: price.key,
        label,
        unit,
        prices: [undefined, undefined],
      }
      row.prices[index] = price
      rows.set(price.key, row)
    }
  }
  const notices = [
    ...new Set(
      summaries.flatMap((summary) => (summary.notice ? [summary.notice] : []))
    ),
  ]

  return (
    <div className='space-y-4'>
      <StaticDataTable<ComparisonRow>
        className='rounded-tile'
        tableProps={{ 'aria-label': t('Model price comparison') }}
        tableClassName='min-w-[600px] table-fixed [&_td]:px-5 [&_td]:py-5 [&_th]:h-auto [&_th]:px-5 [&_th]:py-5 [&_[data-comparison-price]]:font-mono [&_[data-comparison-price]]:text-lg [&_[data-comparison-price]]:font-semibold'
        columns={[
          {
            id: 'metric',
            header: t('Billing item'),
            className: 'w-[28%]',
            cellClassName: 'align-middle whitespace-normal',
            cell: (row) => (
              <div className='space-y-1.5'>
                <span className='font-medium'>{row.label}</span>{' '}
                <span
                  data-table-text='secondary'
                  className='text-muted-foreground block text-xs'
                >
                  / {row.unit}
                </span>
              </div>
            ),
          },
          ...props.models.map((model, index) => ({
            id: `model-${index}`,
            header: (
              <div className='space-y-1.5'>
                <span className='block font-mono break-all whitespace-normal'>
                  {model.model_name}
                </span>
                <span
                  data-table-text='secondary'
                  className='text-muted-foreground block text-xs font-normal'
                >
                  {(props.selectedGroups?.[index] ??
                    props.options.selectedGroup ??
                    FILTER_ALL) === FILTER_ALL
                    ? t('Best available price')
                    : (props.selectedGroups?.[index] ??
                      props.options.selectedGroup)}
                </span>
              </div>
            ),
            cellClassName: (row: ComparisonRow) => {
              const price = row.prices[index]
              const other = row.prices[1 - index]
              return cn(
                'align-middle whitespace-normal',
                price?.comparable &&
                  other?.comparable &&
                  price.max < other.min &&
                  'bg-tone-green'
              )
            },
            cell: (row: ComparisonRow) => {
              const price = row.prices[index]
              const other = row.prices[1 - index]
              if (!price) {
                return (
                  <span className='text-muted-foreground text-sm'>
                    {summaries[index].entries.length === 0 &&
                    summaries[index].notice
                      ? t(summaries[index].notice)
                      : '—'}
                  </span>
                )
              }
              if (price.cases?.length) {
                return <ModelComparisonPriceCases cases={price.cases} />
              }
              const lower =
                price.comparable && other?.comparable && price.max < other.min
              const equal =
                price.comparable && other?.comparable && price.min === other.min
              return (
                <div className='space-y-2.5'>
                  <span
                    data-comparison-price
                    className={cn(
                      'block font-mono text-lg font-semibold break-words tabular-nums',
                      lower && 'text-success'
                    )}
                  >
                    {price.formatted}
                  </span>
                  {price.comparable &&
                    other?.comparable &&
                    Math.max(price.max, other.max) > 0 && (
                      <div
                        aria-hidden
                        className='bg-muted h-1.5 max-w-48 overflow-hidden rounded-full'
                      >
                        <div
                          className={cn(
                            'h-full rounded-full',
                            lower ? 'bg-success/60' : 'bg-foreground/20'
                          )}
                          style={{
                            width: `${(price.max / Math.max(price.max, other.max)) * 100}%`,
                          }}
                        />
                      </div>
                    )}
                  {lower && (
                    <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                      <Badge
                        variant='secondary'
                        className='bg-tone-green text-success'
                      >
                        {t('Lower price')}
                      </Badge>
                      <span
                        data-table-text='secondary'
                        className='text-success text-xs'
                      >
                        {t('Lower by {{percent}}%', {
                          percent: formatNumber(
                            (1 - price.max / other.min) * 100,
                            locale
                          ),
                        })}
                      </span>
                    </div>
                  )}
                  {equal && (
                    <span
                      data-table-text='secondary'
                      className='text-muted-foreground block text-xs'
                    >
                      {t('Same price')}
                    </span>
                  )}
                </div>
              )
            },
          })),
        ]}
        data={[...rows.values()]}
        getRowKey={(row) => row.id}
        emptyContent={
          <span className='text-muted-foreground'>
            {notices.map((notice) => t(notice)).join(' · ') || t('Unset price')}
          </span>
        }
      />
      {notices.map((notice) => (
        <p key={notice} className='text-muted-foreground text-xs leading-6'>
          {t(notice)}
        </p>
      ))}
      <p className='text-muted-foreground text-xs leading-6'>
        {t(
          'A dash means that this price item is not available. Only prices with the same billing unit are highlighted.'
        )}
      </p>
    </div>
  )
}
