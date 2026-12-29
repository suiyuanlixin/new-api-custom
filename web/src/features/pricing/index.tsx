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
import { useCallback, useMemo } from 'react'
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
} from './components'
import { PricingHeader } from './components/pricing-header'
import {
  DEFAULT_PRICING_PAGE_SIZE,
  EXCLUDED_GROUPS,
  VIEW_MODES,
} from './constants'
import { useFilters } from './hooks/use-filters'
import { usePricingData } from './hooks/use-pricing-data'

export function Pricing() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const {
    models,
    vendors,
    groupRatio,
    usableGroup,
    modelOrder,
    isFetching,
    error,
    hasData,
    refetch,
    isLoading,
    priceRate,
    usdExchangeRate,
  } = usePricingData(true, { errorToast: false })

  const {
    filterState,
    pagination,
    setPagination,
    searchInput,
    sortBy,
    vendorFilter,
    groupFilter,
    quotaTypeFilter,
    endpointTypeFilter,
    tagFilter,
    tokenUnit,
    viewMode,
    recommendations,
    setSearchInput,
    setSortBy,
    setVendorFilter,
    setGroupFilter,
    setQuotaTypeFilter,
    setEndpointTypeFilter,
    setTagFilter,
    setTokenUnit,
    setViewMode,
    filteredModels,
    hasActiveFilters,
    activeFilterCount,
    availableTags,
    clearFilters,
    clearSearch,
  } = useFilters(models, modelOrder)

  const catalogSearch = useMemo(() => {
    const pageSize =
      viewMode === VIEW_MODES.TABLE
        ? pagination.pageSize
        : DEFAULT_PRICING_PAGE_SIZE
    const page = Math.min(
      pagination.pageIndex + 1,
      Math.ceil(filteredModels.length / pageSize)
    )
    return {
      ...filterState,
      sort: sortBy === 'name' ? sortBy : undefined,
      page: page > 1 ? page : undefined,
      pageSize:
        pagination.pageSize === DEFAULT_PRICING_PAGE_SIZE
          ? undefined
          : pagination.pageSize,
    }
  }, [filterState, sortBy, filteredModels.length, pagination, viewMode])

  // Keep local filters on the catalog history entry without navigating on every keystroke.
  const saveCatalog = useCallback(
    () =>
      navigate({
        to: '/pricing',
        search: catalogSearch,
        replace: true,
        resetScroll: false,
      }),
    [catalogSearch, navigate]
  )

  const handleModelClick = useCallback(
    async (modelName: string) => {
      await saveCatalog()
      await navigate({
        to: '/pricing/$modelId',
        params: { modelId: modelName },
        search: catalogSearch,
      })
    },
    [catalogSearch, navigate, saveCatalog]
  )

  const handleCompare = useCallback(
    async (first?: string) => {
      await saveCatalog()
      await navigate({
        to: '/pricing/compare',
        search: { ...catalogSearch, first },
      })
    },
    [catalogSearch, navigate, saveCatalog]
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
    if (error && !hasData) {
      return (
        <ErrorState
          className='bg-card rounded-panel'
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      )
    }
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
          models={filteredModels}
          page={pagination.pageIndex + 1}
          onPageChange={(page) =>
            setPagination((prev) => ({ ...prev, pageIndex: page - 1 }))
          }
          onModelClick={handleModelClick}
          onModelCompare={handleCompare}
          priceRate={priceRate}
          usdExchangeRate={usdExchangeRate}
          tokenUnit={tokenUnit}
          recommendations={recommendations}
          selectedGroup={groupFilter}
        />
      )
    }

    return (
      <PricingTable
        models={filteredModels}
        pagination={pagination}
        onPaginationChange={setPagination}
        priceRate={priceRate}
        usdExchangeRate={usdExchangeRate}
        tokenUnit={tokenUnit}
        recommendations={recommendations}
        selectedGroup={groupFilter}
        onModelClick={handleModelClick}
      />
    )
  }

  if (isLoading) {
    return (
      <PublicLayout
        showMainContainer={false}
        headerProps={{ containerClassName: 'max-w-[1800px]' }}
      >
        <div className='mx-auto w-full max-w-[1800px] px-4 pt-20 pb-8 sm:pb-10 md:px-6 md:pt-24 xl:px-8'>
          <LoadingSkeleton viewMode={viewMode} />
        </div>
      </PublicLayout>
    )
  }

  return (
    <PublicLayout
      showMainContainer={false}
      headerProps={{ containerClassName: 'max-w-[1800px]' }}
    >
      <div className='relative'>
        <PageTransition className='relative mx-auto w-full max-w-[1800px] px-4 pt-20 pb-8 sm:pb-10 md:px-6 md:pt-24 xl:px-8'>
          <PricingHeader
            action={
              <Button
                variant='outline'
                size='sm'
                role='link'
                render={
                  <Link
                    to='/pricing/compare'
                    search={catalogSearch}
                    onClick={(event) => {
                      if (
                        event.button !== 0 ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.shiftKey ||
                        event.altKey
                      ) {
                        return
                      }
                      event.preventDefault()
                      void handleCompare()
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

          <div className='grid gap-3 md:gap-4 xl:grid-cols-[280px_minmax(0,1fr)]'>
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
              className='hover-scrollbar sticky top-24 hidden max-h-[calc(100dvh-7rem)] self-start overflow-y-auto xl:block'
            />

            <main className='min-w-0 space-y-3 md:space-y-4'>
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

              {error && hasData && (
                <Alert variant='destructive'>
                  <AlertDescription>
                    {t(
                      'Refresh failed. Showing the last successfully fetched data.'
                    )}
                  </AlertDescription>
                </Alert>
              )}
              {renderPricingContent()}
            </main>
          </div>
        </PageTransition>
      </div>
    </PublicLayout>
  )
}
