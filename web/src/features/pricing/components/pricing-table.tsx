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
import type { OnChangeFn, Row, PaginationState } from '@tanstack/react-table'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DataTablePagination,
  DataTableRow,
  DataTableView,
  useDataTable,
} from '@/components/data-table'
import { Card, CardFooter } from '@/components/ui/card'

import { DEFAULT_PRICING_PAGE_SIZE, DEFAULT_TOKEN_UNIT } from '../constants'
import type { PricingSearch } from '../lib/search'
import type { ModelRecommendations, PricingModel, TokenUnit } from '../types'
import { usePricingColumns } from './pricing-columns'

export interface PricingTableProps {
  models: PricingModel[]
  catalogSearch?: PricingSearch
  recommendations?: ModelRecommendations
  pagination?: PaginationState
  onPaginationChange?: OnChangeFn<PaginationState>
  isLoading?: boolean
  priceRate?: number
  usdExchangeRate?: number
  tokenUnit?: TokenUnit
  showRechargePrice?: boolean
  selectedGroup?: string
  onModelClick?: (modelName: string) => void
}

export function PricingTable(props: PricingTableProps) {
  const { t } = useTranslation()
  const {
    models,
    isLoading = false,
    priceRate = 1,
    usdExchangeRate = 1,
    tokenUnit = DEFAULT_TOKEN_UNIT,
    showRechargePrice = false,
    selectedGroup,
    onModelClick,
  } = props

  // Debounced searches change the rows independently of price options.
  // Keep the column renderers mounted across those updates.
  const columnOptions = useMemo(
    () => ({
      recommendations: props.recommendations,
      catalogSearch: props.catalogSearch,
      onModelClick,
      tokenUnit,
      priceRate,
      usdExchangeRate,
      showRechargePrice,
      selectedGroup,
    }),
    [
      props.recommendations,
      props.catalogSearch,
      onModelClick,
      tokenUnit,
      priceRate,
      usdExchangeRate,
      showRechargePrice,
      selectedGroup,
    ]
  )
  const columns = usePricingColumns(columnOptions)

  const { table } = useDataTable({
    data: models,
    columns,
    initialPagination: { pageIndex: 0, pageSize: DEFAULT_PRICING_PAGE_SIZE },
    pagination: props.pagination,
    onPaginationChange: props.onPaginationChange,
    manualPagination: false,
    enableSorting: false,
    autoResetPageIndex: false,
    ensurePageInRange: (pageCount) => {
      if (
        props.pagination &&
        pageCount > 0 &&
        props.pagination.pageIndex >= pageCount
      ) {
        props.onPaginationChange?.({
          ...props.pagination,
          pageIndex: pageCount - 1,
        })
      }
    },
    withFilteredRowModel: false,
    withSortedRowModel: false,
    withFacetedRowModel: false,
  })

  return (
    <Card className='rounded-business gap-0 py-0'>
      <DataTableView
        containerClassName='rounded-none border-0'
        table={table}
        isLoading={isLoading}
        emptyTitle={t('No Models Found')}
        emptyDescription={t('No models match your current filters.')}
        skeletonKeyPrefix='pricing-skeleton'
        applyHeaderSize
        getColumnClassName={(_columnId, kind) =>
          kind === 'header' ? 'text-muted-foreground font-medium' : undefined
        }
        renderRow={(row: Row<PricingModel>) => (
          <DataTableRow
            key={row.id}
            row={row}
            cellRenderColumns={table.options.columns}
            className='hover:bg-accent focus-within:bg-accent cursor-pointer transition-colors'
            onClick={(event) => {
              if (
                (event.target as Element).closest('a,button,[role="button"]')
              ) {
                return
              }
              onModelClick?.(row.original.model_name)
            }}
          />
        )}
      />

      {!isLoading && models.length > 0 && (
        <CardFooter className='bg-muted block p-3 md:px-4'>
          <DataTablePagination table={table} />
        </CardFooter>
      )}
    </Card>
  )
}
