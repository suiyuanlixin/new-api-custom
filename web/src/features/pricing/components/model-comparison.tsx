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
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowLeft, ArrowLeftRight, GitCompareArrows } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { PublicLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { GroupSelector } from '@/components/model-group-selector'
import { PageTransition } from '@/components/page-transition'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

import { DEFAULT_TOKEN_UNIT, EXCLUDED_GROUPS, FILTER_ALL } from '../constants'
import { usePricingData } from '../hooks/use-pricing-data'
import { ModelComparisonPicker } from './model-comparison-picker'
import { ModelComparisonTable } from './model-comparison-table'

export function ModelComparison() {
  const { t } = useTranslation()
  const search = useSearch({ from: '/pricing/compare' })
  const navigate = useNavigate({ from: '/pricing/compare' })
  const data = usePricingData()
  const first = data.models.find((model) => model.model_name === search.first)
  const second = data.models.find(
    (model) =>
      model.model_name === search.second &&
      model.model_name !== first?.model_name
  )
  const group = search.group || FILTER_ALL
  const tokenUnit = search.tokenUnit ?? DEFAULT_TOKEN_UNIT
  const showRechargePrice = search.rechargePrice ?? false
  const modelOptions = useMemo(
    () =>
      data.models
        .map((model) => ({
          value: model.model_name,
          label: model.model_name,
          category: model.vendor_name,
          description: model.description,
        }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [data.models]
  )
  const groupOptions = useMemo(
    () => [
      { value: FILTER_ALL, label: t('Best available price') },
      ...Object.entries(data.usableGroup)
        .filter(([name]) => !EXCLUDED_GROUPS.includes(name))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, details]) => ({
          value: name,
          label: name,
          ratio: data.groupRatio[name],
          desc: details.desc,
        })),
    ],
    [data.usableGroup, data.groupRatio, t]
  )
  const backSearch = {
    search: search.search,
    sort: search.sort,
    vendor: search.vendor,
    quotaType: search.quotaType,
    endpointType: search.endpointType,
    tag: search.tag,
    view: search.view,
    group: search.group,
    tokenUnit,
    rechargePrice: showRechargePrice,
  }

  return (
    <PublicLayout showMainContainer={false}>
      <PageTransition className='mx-auto w-full max-w-6xl space-y-5 px-4 pt-20 pb-10 sm:pt-24 md:px-6'>
        <Button
          variant='ghost'
          size='sm'
          role='link'
          render={<Link to='/pricing' search={backSearch} />}
        >
          <ArrowLeft aria-hidden className='size-4' />
          {t('Back to Model Square')}
        </Button>
        <header className='flex items-start gap-4'>
          <div
            className='bg-primary/5 flex size-12 shrink-0 items-center justify-center rounded-xl border'
            aria-hidden
          >
            <GitCompareArrows className='size-6' />
          </div>
          <div className='space-y-2'>
            <h1 className='text-2xl font-semibold tracking-tight sm:text-3xl'>
              {t('Model comparison')}
            </h1>
            <p className='text-muted-foreground text-sm leading-6'>
              {t(
                'Compare model prices side by side to find the right fit for your workload.'
              )}
            </p>
          </div>
        </header>
        {data.isLoading && <LoadingState />}
        {!data.isLoading && data.error && (
          <ErrorState
            onRetry={() => {
              void data.refetch()
            }}
          />
        )}
        {!data.isLoading && !data.error && data.models.length === 0 && (
          <EmptyState title={t('No models available')} />
        )}
        {!data.isLoading && !data.error && data.models.length > 0 && (
          <>
            <section
              aria-label={t('Models to compare')}
              className='relative grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6'
            >
              <ModelComparisonPicker
                id='comparison-first'
                label={t('First model')}
                model={first}
                unavailable={Boolean(search.first && !first)}
                options={modelOptions.filter(
                  (option) => option.value !== second?.model_name
                )}
                onChange={(name) => {
                  void navigate({
                    search: (previous) => ({ ...previous, first: name }),
                    replace: true,
                  })
                }}
              />
              <ModelComparisonPicker
                id='comparison-second'
                label={t('Second model')}
                model={second}
                unavailable={Boolean(
                  search.second &&
                  search.second !== first?.model_name &&
                  !second
                )}
                options={modelOptions.filter(
                  (option) => option.value !== first?.model_name
                )}
                onChange={(name) => {
                  void navigate({
                    search: (previous) => ({ ...previous, second: name }),
                    replace: true,
                  })
                }}
              />
              <Button
                variant='outline'
                size='icon'
                className='absolute top-1/2 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-1/2 rounded-full md:flex'
                aria-label={t('Swap models')}
                disabled={!first || !second}
                onClick={() => {
                  void navigate({
                    search: (previous) => ({
                      ...previous,
                      first: search.second,
                      second: search.first,
                    }),
                    replace: true,
                  })
                }}
              >
                <ArrowLeftRight aria-hidden className='size-4' />
              </Button>
            </section>
            <Card className='gap-4 shadow-none'>
              <CardHeader className='flex flex-col justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center'>
                <div className='space-y-1'>
                  <CardTitle>{t('Price comparison')}</CardTitle>
                  <p className='text-muted-foreground text-xs'>
                    {t(
                      'Use the same group and display settings for both models.'
                    )}
                  </p>
                </div>
                <div className='flex flex-wrap gap-2'>
                  <ToggleGroup
                    variant='outline'
                    size='sm'
                    aria-label={t('Price display mode')}
                    value={[showRechargePrice ? 'recharge' : 'standard']}
                    onValueChange={(values) => {
                      if (values.length) {
                        void navigate({
                          search: (previous) => ({
                            ...previous,
                            rechargePrice: values[0] === 'recharge',
                          }),
                          replace: true,
                        })
                      }
                    }}
                  >
                    <ToggleGroupItem value='standard'>
                      {t('Standard')}
                    </ToggleGroupItem>
                    <ToggleGroupItem value='recharge'>
                      {t('Recharge')}
                    </ToggleGroupItem>
                  </ToggleGroup>
                  <ToggleGroup
                    variant='outline'
                    size='sm'
                    aria-label={t('Token unit')}
                    value={[tokenUnit]}
                    onValueChange={(values) => {
                      const value = values[0]
                      if (value === 'M' || value === 'K') {
                        void navigate({
                          search: (previous) => ({
                            ...previous,
                            tokenUnit: value,
                          }),
                          replace: true,
                        })
                      }
                    }}
                  >
                    <ToggleGroupItem value='M'>/1M</ToggleGroupItem>
                    <ToggleGroupItem value='K'>/1K</ToggleGroupItem>
                  </ToggleGroup>
                </div>
              </CardHeader>
              <CardContent className='space-y-5'>
                <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3'>
                  <Label htmlFor='comparison-group' className='shrink-0'>
                    {t('Model Group')}
                  </Label>
                  <GroupSelector
                    showLabel
                    id='comparison-group'
                    aria-label={t('Model Group')}
                    groups={groupOptions}
                    selectedGroup={group}
                    className='w-full justify-between sm:w-56'
                    onGroupChange={(value) => {
                      void navigate({
                        search: (previous) => ({ ...previous, group: value }),
                        replace: true,
                      })
                    }}
                  />
                </div>
                {group === FILTER_ALL && (
                  <p className='text-muted-foreground text-xs'>
                    {t(
                      'Best available price uses the lowest group price for each model. The selected groups may differ.'
                    )}
                  </p>
                )}
                {first && second ? (
                  <>
                    <ModelComparisonTable
                      models={[first, second]}
                      options={{
                        tokenUnit,
                        showRechargePrice,
                        priceRate: data.priceRate,
                        usdExchangeRate: data.usdExchangeRate,
                        selectedGroup: group,
                      }}
                    />
                    <div className='flex flex-wrap gap-3'>
                      {[first, second].map((model) => (
                        <Button
                          key={model.model_name}
                          variant='outline'
                          role='link'
                          className='max-w-full'
                          render={
                            <Link
                              to='/pricing/$modelId'
                              params={{ modelId: model.model_name }}
                              search={backSearch}
                            />
                          }
                        >
                          <span className='truncate'>
                            {t('Details')}: {model.model_name}
                          </span>
                        </Button>
                      ))}
                    </div>
                  </>
                ) : (
                  <EmptyState
                    icon={GitCompareArrows}
                    title={t('Choose two models to compare')}
                    description={
                      data.models.length < 2
                        ? t('At least two models are needed for comparison.')
                        : t('Select a model above to compare its pricing.')
                    }
                  />
                )}
              </CardContent>
            </Card>
          </>
        )}
      </PageTransition>
    </PublicLayout>
  )
}
