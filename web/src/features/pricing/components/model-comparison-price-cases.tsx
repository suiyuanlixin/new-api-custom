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

import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { formatBillingCondition } from '../lib/billing-expression/condition-display'
import type { ComparisonPriceCase } from '../lib/comparison-pricing'
import { taskTierConditions } from '../lib/task-price-display'

export function ModelComparisonPriceCases(props: {
  cases: ComparisonPriceCase[]
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  return (
    <div className='flex min-w-0 flex-col gap-2'>
      {[
        ...new Map(
          props.cases.map((item) => [JSON.stringify(item), item])
        ).entries(),
      ].map(([key, item]) => {
        let condition = t('All requests')
        if (item.taskTier) {
          condition =
            taskTierConditions(
              item.taskTier,
              item.usageSchema,
              i18n.language,
              t
            ) || t('Other cases')
        } else if (item.conditionText) {
          condition =
            formatBillingCondition(item.conditionText, t, i18n.language) ??
            t(item.conditionText)
        }
        return (
          <div
            key={key}
            className='bg-muted rounded-tile flex min-w-0 flex-col gap-1.5 p-3 wrap-anywhere only:bg-transparent only:p-0'
          >
            <span
              data-comparison-price
              className='block font-mono text-lg font-semibold tabular-nums'
            >
              {item.formatted}
            </span>
            <span
              data-table-text='secondary'
              className='text-muted-foreground block text-xs leading-5 whitespace-normal'
            >
              {[item.provider, condition].filter(Boolean).join(' · ')}
            </span>
            {item.requestRules?.map((rule) => (
              <span
                key={rule.condition}
                data-table-text='secondary'
                className='text-muted-foreground block text-xs leading-5 whitespace-normal'
              >
                {formatBillingCondition(rule.condition, t, i18n.language) ??
                  rule.condition}{' '}
                × {formatNumber(rule.multiplier, locale)}
              </span>
            ))}
          </div>
        )
      })}
    </div>
  )
}
