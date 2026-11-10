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
import { ArrowLeft, X, GitCompareArrows } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { PublicLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { PageTransition } from '@/components/page-transition'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

import { DEFAULT_TOKEN_UNIT, EXCLUDED_GROUPS, FILTER_ALL } from '../constants'
import { usePricingData } from '../hooks/use-pricing-data'
import { ModelComparisonEstimator } from './model-comparison-estimator'
import { ModelComparisonPicker } from './model-comparison-picker'
import { ModelComparisonTable } from './model-comparison-table'
import { PricingHeader } from './pricing-header'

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
  const groups = useMemo(
    () =>
      Object.keys(data.usableGroup)
        .filter((group) => !EXCLUDED_GROUPS.includes(group))
        .sort((a, b) => a.localeCompare(b)),
    [data.usableGroup]
  )
  const selectedGroups = [first, second].map((model, index) => {
    const requested =
      (index === 0 ? search.firstGroup : search.secondGroup) ?? search.group
    if (
      requested &&
      groups.includes(requested) &&
      (!model || model.enable_groups.includes(requested))
    ) {
      return requested
    }
    return FILTER_ALL
  }) as [string, string]
  const sortedModels = useMemo(
    () =>
      [...data.models].sort((a, b) => a.model_name.localeCompare(b.model_name)),
    [data.models]
  )
  const tokenUnit = search.tokenUnit ?? DEFAULT_TOKEN_UNIT
  const showRechargePrice = search.rechargePrice ?? false
  const options = {
    tokenUnit,
    showRechargePrice,
    priceRate: data.priceRate,
    usdExchangeRate: data.usdExchangeRate,
  }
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
      <PageTransition className='relative mx-auto w-full max-w-[1800px] px-4 pt-16 pb-8 sm:pt-20 sm:pb-10 md:px-6 xl:px-8'>
        <PricingHeader
          title={t('Model comparison')}
          description={t(
            'Compare model prices side by side to find the right fit for your workload.'
          )}
        >
          <div className='flex lg:justify-end'>
            <Button
              variant='outline'
              role='link'
              render={<Link to='/pricing' search={backSearch} />}
            >
              <ArrowLeft aria-hidden className='size-4' />
              {t('Back to Model Square')}
            </Button>
          </div>
        </PricingHeader>
        <main className='space-y-4'>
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
                className='bg-card rounded-xl border p-4 sm:p-5'
              >
                <div className='mb-4 flex items-center justify-between gap-3 border-b pb-4'>
                  <h2 className='text-base leading-snug font-medium'>
                    {t('Models to compare')}
                  </h2>
                  <Button
                    variant='outline'
                    size='sm'
                    disabled={!search.first && !search.second}
                    onClick={() => {
                      void navigate({
                        search: (previous) => ({
                          ...previous,
                          first: undefined,
                          second: undefined,
                        }),
                        replace: true,
                      })
                    }}
                  >
                    <X aria-hidden className='size-3.5' />
                    {t('Clear selection')}
                  </Button>
                </div>
                <div className='grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-8'>
                  <ModelComparisonPicker
                    id='comparison-first'
                    label={t('First model')}
                    model={first}
                    unavailable={Boolean(search.first && !first)}
                    models={sortedModels.filter(
                      (model) => model.model_name !== second?.model_name
                    )}
                    groups={groups.map((group) => ({
                      value: group,
                      label: group,
                      ratio: data.groupRatio[group],
                      desc: data.usableGroup[group]?.desc,
                    }))}
                    selectedGroup={selectedGroups[0]}
                    options={options}
                    onModelChange={(name) => {
                      void navigate({
                        search: (previous) => ({
                          ...previous,
                          first: name,
                          firstGroup: selectedGroups[0],
                        }),
                        replace: true,
                      })
                    }}
                    onGroupChange={(group) => {
                      void navigate({
                        search: (previous) => ({
                          ...previous,
                          firstGroup: group,
                          first:
                            group === FILTER_ALL ||
                            first?.enable_groups.includes(group)
                              ? previous.first
                              : undefined,
                        }),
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
                    models={sortedModels.filter(
                      (model) => model.model_name !== first?.model_name
                    )}
                    groups={groups.map((group) => ({
                      value: group,
                      label: group,
                      ratio: data.groupRatio[group],
                      desc: data.usableGroup[group]?.desc,
                    }))}
                    selectedGroup={selectedGroups[1]}
                    options={options}
                    onModelChange={(name) => {
                      void navigate({
                        search: (previous) => ({
                          ...previous,
                          second: name,
                          secondGroup: selectedGroups[1],
                        }),
                        replace: true,
                      })
                    }}
                    onGroupChange={(group) => {
                      void navigate({
                        search: (previous) => ({
                          ...previous,
                          secondGroup: group,
                          second:
                            group === FILTER_ALL ||
                            second?.enable_groups.includes(group)
                              ? previous.second
                              : undefined,
                        }),
                        replace: true,
                      })
                    }}
                  />
                </div>
              </section>
              <Card className='gap-4 shadow-none'>
                <CardHeader className='flex flex-col justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center'>
                  <div className='space-y-1'>
                    <CardTitle>{t('Price comparison')}</CardTitle>
                    <p className='text-muted-foreground text-xs'>
                      {t('Prices use the group selected for each model.')}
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
                  {selectedGroups.includes(FILTER_ALL) && (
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
                        selectedGroups={selectedGroups}
                        options={options}
                      />
                      <div className='flex flex-wrap gap-3'>
                        {[first, second].map((model, index) => (
                          <Button
                            key={model.model_name}
                            variant='outline'
                            role='link'
                            className='max-w-full'
                            render={
                              <Link
                                to='/pricing/$modelId'
                                params={{ modelId: model.model_name }}
                                search={{
                                  ...backSearch,
                                  group: selectedGroups[index],
                                }}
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
              {first && second && (
                <ModelComparisonEstimator
                  models={[first, second]}
                  selectedGroups={selectedGroups}
                  options={options}
                />
              )}
            </>
          )}
        </main>
      </PageTransition>
    </PublicLayout>
  )
}
