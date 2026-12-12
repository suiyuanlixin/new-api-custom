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
import { Link, useNavigate } from '@tanstack/react-router'
import { GitCompareArrows } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { PublicLayout } from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

import {
  LoadingSkeleton,
  EmptyState,
  PricingTable,
  PricingSidebar,
  PricingToolbar,
  ModelCardGrid,
  ModelDetailsDrawer,
} from './components'
import { PricingHeader } from './components/pricing-header'
import { EXCLUDED_GROUPS, VIEW_MODES } from './constants'
import { useFilters } from './hooks/use-filters'
import { usePricingData } from './hooks/use-pricing-data'

export function Pricing() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [selectedModelName, setSelectedModelName] = useState<string | null>(
    null
  )

  const {
    models,
    vendors,
    groupRatio,
    usableGroup,
    endpointMap,
    autoGroups,
    modelOrder,
    isLoading,
    isFetching,
    error,
    hasData,
    refetch,
    priceRate,
    usdExchangeRate,
  } = usePricingData(true, { errorToast: false })

  const {
    searchInput,
    vendorFilter,
    groupFilter,
    quotaTypeFilter,
    endpointTypeFilter,
    tagFilter,
    tokenUnit,
    viewMode,
    sortBy,
    setSearchInput,
    setVendorFilter,
    setGroupFilter,
    setQuotaTypeFilter,
    setEndpointTypeFilter,
    setTagFilter,
    setTokenUnit,
    setViewMode,
    setSortBy,
    filteredModels,
    recommendations,
    hasActiveFilters,
    activeFilterCount,
    availableTags,
    clearFilters,
    clearSearch,
  } = useFilters(models, modelOrder)

  const handleModelClick = useCallback((modelName: string) => {
    setSelectedModelName(modelName)
  }, [])

  const selectedModel = useMemo(
    () =>
      selectedModelName
        ? (models || []).find(
            (model) => model.model_name === selectedModelName
          ) || null
        : null,
    [models, selectedModelName]
  )

  const availableGroups = useMemo(
    () =>
      Object.keys(usableGroup || {}).filter(
        (g) => !EXCLUDED_GROUPS.includes(g)
      ),
    [usableGroup]
  )

  const handleClearAll = useCallback(() => {
    clearFilters()
    clearSearch()
  }, [clearFilters, clearSearch])

  const renderPricingContent = () => {
    if (filteredModels.length === 0) {
      return (
        <EmptyState
          searchQuery={searchInput}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={handleClearAll}
        />
      )
    }

    if (viewMode === VIEW_MODES.CARD) {
      return (
        <ModelCardGrid
          key={sortBy}
          models={filteredModels}
          recommendations={recommendations}
          onModelClick={handleModelClick}
          onModelCompare={(modelName) => {
            void navigate({
              to: '/pricing/compare',
              search: {
                first: modelName,
                search: searchInput || undefined,
                sort: sortBy,
                vendor: vendorFilter,
                quotaType: quotaTypeFilter,
                endpointType: endpointTypeFilter,
                tag: tagFilter,
                view: viewMode,
                group: groupFilter,
                tokenUnit,
              },
            })
          }}
          tokenUnit={tokenUnit}
          selectedGroup={groupFilter}
        />
      )
    }

    return (
      <PricingTable
        key={sortBy}
        models={filteredModels}
        recommendations={recommendations}
        tokenUnit={tokenUnit}
        selectedGroup={groupFilter}
        onModelClick={handleModelClick}
      />
    )
  }

  if (isLoading) {
    return (
      <PublicLayout frame='wide'>
        <LoadingSkeleton viewMode={viewMode} />
      </PublicLayout>
    )
  }

  if (error && !hasData) {
    return (
      <PublicLayout frame='wide'>
        <PricingHeader>{null}</PricingHeader>
        <ErrorState onRetry={() => void refetch()} retrying={isFetching} />
      </PublicLayout>
    )
  }

  return (
    <PublicLayout frame='wide'>
      <div className='relative'>
        <PageTransition className='min-w-0'>
          <PricingHeader
            action={
              <Button
                variant='outline'
                size='sm'
                role='link'
                render={
                  <Link
                    to='/pricing/compare'
                    search={{
                      search: searchInput || undefined,
                      sort: sortBy,
                      vendor: vendorFilter,
                      group: groupFilter,
                      quotaType: quotaTypeFilter,
                      endpointType: endpointTypeFilter,
                      tag: tagFilter,
                      tokenUnit,
                      view: viewMode,
                    }}
                  />
                }
              >
                <GitCompareArrows aria-hidden className='size-4' />
                {t('Model comparison')}
              </Button>
            }
            count={models?.length || 0}
            searchInput={searchInput}
            onSearchChange={setSearchInput}
            onClearSearch={clearSearch}
          />

          {error && (
            <Alert variant='destructive' className='mb-4'>
              <AlertDescription>
                {t(
                  'Refresh failed. Showing the last successfully fetched data.'
                )}
              </AlertDescription>
            </Alert>
          )}

          <div className='grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]'>
            <PricingSidebar
              quotaTypeFilter={quotaTypeFilter}
              endpointTypeFilter={endpointTypeFilter}
              vendorFilter={vendorFilter}
              groupFilter={groupFilter}
              tagFilter={tagFilter}
              onQuotaTypeChange={setQuotaTypeFilter}
              onEndpointTypeChange={setEndpointTypeFilter}
              onVendorChange={setVendorFilter}
              onGroupChange={setGroupFilter}
              onTagChange={setTagFilter}
              vendors={vendors || []}
              groups={availableGroups}
              groupRatios={groupRatio}
              tags={availableTags}
              models={models || []}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={clearFilters}
              className='hover-scrollbar sticky top-(--page-top) hidden max-h-[calc(100dvh-var(--page-top)-1rem)] self-start overflow-y-auto xl:block'
            />

            <div className='min-w-0 space-y-4'>
              <PricingToolbar
                filteredCount={filteredModels.length}
                totalCount={models?.length}
                sortBy={sortBy}
                onSortChange={setSortBy}
                tokenUnit={tokenUnit}
                onTokenUnitChange={setTokenUnit}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                quotaTypeFilter={quotaTypeFilter}
                endpointTypeFilter={endpointTypeFilter}
                vendorFilter={vendorFilter}
                groupFilter={groupFilter}
                tagFilter={tagFilter}
                onQuotaTypeChange={setQuotaTypeFilter}
                onEndpointTypeChange={setEndpointTypeFilter}
                onVendorChange={setVendorFilter}
                onGroupChange={setGroupFilter}
                onTagChange={setTagFilter}
                vendors={vendors || []}
                groups={availableGroups}
                groupRatios={groupRatio}
                tags={availableTags}
                models={models || []}
                hasActiveFilters={hasActiveFilters}
                activeFilterCount={activeFilterCount}
                onClearFilters={clearFilters}
              />

              {renderPricingContent()}
            </div>
          </div>

          {selectedModel && (
            <ModelDetailsDrawer
              open={Boolean(selectedModel)}
              onOpenChange={(open) => {
                if (!open) setSelectedModelName(null)
              }}
              model={selectedModel}
              groupRatio={groupRatio || {}}
              usableGroup={usableGroup || {}}
              endpointMap={
                (endpointMap as Record<
                  string,
                  { path?: string; method?: string }
                >) || {}
              }
              autoGroups={autoGroups || []}
              priceRate={priceRate ?? 1}
              usdExchangeRate={usdExchangeRate ?? 1}
              tokenUnit={tokenUnit}
            />
          )}
        </PageTransition>
      </div>
    </PublicLayout>
  )
}
