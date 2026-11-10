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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toIntlLocale } from '@/i18n/languages'
import { formatBillingCurrencyFromUSD } from '@/lib/currency'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { useBillingTime } from '../hooks/use-billing-time'
import { compileBillingExpression } from '../lib/billing-expression/parser'
import {
  COMPARISON_TOKEN_FIELDS,
  estimateComparisonCost,
  getComparisonExpression,
} from '../lib/comparison-pricing'
import type { ExtraTokenValues } from '../lib/tier-expr'
import type { PricingModel } from '../types'
import type { ModelPriceCellOptions } from './model-price-cell'

export function ModelComparisonEstimator(props: {
  models: [PricingModel, PricingModel]
  selectedGroups: [string, string]
  options: ModelPriceCellOptions
}) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  useSystemConfigStore((state) => state.config.currency)
  const [prompt, setPrompt] = useState('1000')
  const [completion, setCompletion] = useState('1000')
  const [length, setLength] = useState('')
  const [extraDrafts, setExtraDrafts] = useState<Record<string, string>>({})
  const expressions = props.models.map((model) =>
    getComparisonExpression(model)
  )
  const firstTime = useBillingTime(expressions[0])
  const secondTime = useBillingTime(expressions[1])
  const extras = Object.fromEntries(
    COMPARISON_TOKEN_FIELDS.map((field) => [
      (field.field ?? '').replace('Price', 'Tokens'),
      Number(extraDrafts[field.key] ?? 0),
    ])
  ) as ExtraTokenValues
  const variables = new Set<string>(
    expressions.flatMap((expression) => {
      const compiled = compileBillingExpression(expression ?? '')
      return compiled.status === 'ready' ? [...compiled.variables] : []
    })
  )
  const fields = COMPARISON_TOKEN_FIELDS.filter(
    (field) =>
      variables.has(field.key) || Number(extraDrafts[field.key] ?? 0) !== 0
  )
  const results = props.models.map((model, index) =>
    estimateComparisonCost(
      model,
      Number(prompt),
      Number(completion),
      extras,
      { ...props.options, selectedGroup: props.selectedGroups[index] },
      new Date((index === 0 ? firstTime : secondTime) ?? Date.now()),
      length.trim() ? Number(length) : undefined
    )
  )

  return (
    <Card data-card-hover='false' className='gap-5 shadow-none'>
      <CardHeader className='space-y-1.5'>
        <CardTitle>{t('Token estimator')}</CardTitle>
        <p className='text-muted-foreground text-sm'>
          {t(
            'Enter the same token usage to compare both estimated costs, including selected groups and recharge settings.'
          )}
        </p>
      </CardHeader>
      <CardContent className='space-y-6'>
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          <div className='space-y-2'>
            <Label htmlFor='comparison-input-tokens'>{t('Input tokens')}</Label>
            <Input
              id='comparison-input-tokens'
              type='number'
              min={0}
              max={2147483647}
              step={1}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='comparison-output-tokens'>
              {t('Output tokens')}
            </Label>
            <Input
              id='comparison-output-tokens'
              type='number'
              min={0}
              max={2147483647}
              step={1}
              value={completion}
              onChange={(event) => setCompletion(event.target.value)}
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='comparison-full-length'>
              {t('Full input length override')}
            </Label>
            <Input
              id='comparison-full-length'
              type='number'
              min={0}
              max={2147483647}
              step={1}
              value={length}
              placeholder={t('Use the existing token total')}
              onChange={(event) => setLength(event.target.value)}
            />
          </div>
          {fields.map((field) => (
            <div key={field.key} className='space-y-2'>
              <Label htmlFor={`comparison-token-${field.key}`}>
                {t(field.shortLabel)}
              </Label>
              <Input
                id={`comparison-token-${field.key}`}
                type='number'
                min={0}
                max={2147483647}
                step={1}
                value={extraDrafts[field.key] ?? '0'}
                onChange={(event) =>
                  setExtraDrafts((previous) => ({
                    ...previous,
                    [field.key]: event.target.value,
                  }))
                }
              />
            </div>
          ))}
        </div>
        <p className='text-muted-foreground text-xs leading-6'>
          {t(
            'Input and output counts are uncached text tokens. Enter cache and media tokens separately; full context length is calculated automatically.'
          )}
        </p>
        <div
          aria-label={t('Estimated cost comparison')}
          className='grid gap-4 md:grid-cols-2'
          aria-live='polite'
        >
          {results.map((result, index) => {
            const other = results[1 - index]
            const lower =
              result.cost !== undefined &&
              other.cost !== undefined &&
              result.cost < other.cost
            return (
              <section
                key={props.models[index].model_name}
                aria-label={props.models[index].model_name}
                className={cn(
                  'space-y-3 rounded-xl border p-5',
                  lower ? 'border-success/30 bg-success/5' : 'bg-muted/20'
                )}
              >
                <h3 className='font-mono text-sm break-all'>
                  {props.models[index].model_name}
                </h3>
                <p className='text-muted-foreground text-xs'>
                  {t('Estimated cost')}
                </p>
                {result.error ? (
                  <p className='text-muted-foreground text-sm leading-6'>
                    {t(result.error)}
                  </p>
                ) : (
                  <p
                    className={cn(
                      'font-mono text-2xl font-semibold tabular-nums',
                      lower && 'text-success'
                    )}
                  >
                    {formatBillingCurrencyFromUSD(result.cost ?? 0, {
                      digitsLarge: 4,
                      digitsSmall: 6,
                      abbreviate: false,
                    })}
                  </p>
                )}
                {result.tier && (
                  <Badge variant='outline'>
                    {t('Hit tier')}: {result.tier}
                  </Badge>
                )}
                {lower &&
                  other.cost !== undefined &&
                  result.cost !== undefined && (
                    <p className='text-success text-sm'>
                      {t('Save {{amount}} ({{percent}}%)', {
                        amount: formatBillingCurrencyFromUSD(
                          other.cost - result.cost,
                          { digitsLarge: 4, digitsSmall: 6, abbreviate: false }
                        ),
                        percent: formatNumber(
                          (1 - result.cost / other.cost) * 100,
                          locale
                        ),
                      })}
                    </p>
                  )}
              </section>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
