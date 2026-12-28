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
import type { Table } from '@tanstack/react-table'
import {
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  ChevronsLeft as DoubleArrowLeftIcon,
  ChevronsRight as DoubleArrowRightIcon,
} from 'lucide-react'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn, getPageNumbers } from '@/lib/utils'

type DataTablePaginationProps<TData> = {
  table: Table<TData>
  compact?: boolean
  /** Only document-scrolling list pages return focus to their results. */
  resultsRef?: RefObject<HTMLElement | null>
}

const PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50, 100] as const
const PAGE_SIZE_SELECT_ITEMS = PAGE_SIZE_OPTIONS.map((pageSize) => ({
  value: `${pageSize}`,
  label: pageSize,
}))

export function DataTablePagination<TData>({
  table,
  compact = false,
  resultsRef,
}: DataTablePaginationProps<TData>) {
  const { t } = useTranslation()
  const pagination = table.getState().pagination
  const currentPage = pagination.pageIndex + 1
  const pageSize = pagination.pageSize
  const totalPages = table.getPageCount()
  const totalRows = table.getRowCount()
  const pageNumbers = getPageNumbers(currentPage, totalPages)
  const pageItems = pageNumbers.map((page, index) => ({
    page,
    key: page === '...' ? `gap-after-${pageNumbers[index - 1]}` : String(page),
  }))

  const paging = useRef(false)
  const selectFocus = useRef<HTMLElement | null>(null)
  const goToPage = (index: number) => {
    if (index === pagination.pageIndex) return
    paging.current = true
    table.setPageIndex(index)
  }

  // A search or filter can also reset pagination. Only move focus after a
  // footer action, and only if the start of the results has scrolled away.
  useLayoutEffect(() => {
    if (!paging.current) return
    paging.current = false
    const panel = resultsRef?.current
    if (!panel) return
    const inset =
      Number.parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingTop
      ) || 0
    if (panel.getBoundingClientRect().top >= inset) return
    selectFocus.current = panel
    panel.scrollIntoView({ block: 'start' })
    panel.focus({ preventScroll: true })
  }, [pagination.pageIndex, pageSize, resultsRef])

  if (compact) {
    return (
      <nav
        aria-label={t('Page')}
        className='flex w-full min-w-0 flex-wrap items-center justify-between gap-2 text-sm'
      >
        <span className='text-muted-foreground min-w-0 [overflow-wrap:anywhere]'>
          {t('Total:')} {totalRows.toLocaleString()}
        </span>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            size='icon'
            className='size-11'
            aria-label={t('Go to previous page')}
            onClick={() => goToPage(pagination.pageIndex - 1)}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeftIcon />
          </Button>
          <span className='tabular-nums' aria-live='polite'>
            {currentPage} / {Math.max(1, totalPages)}
          </span>
          <Button
            variant='outline'
            size='icon'
            className='size-11'
            aria-label={t('Go to next page')}
            onClick={() => goToPage(pagination.pageIndex + 1)}
            disabled={!table.getCanNextPage()}
          >
            <ChevronRightIcon />
          </Button>
        </div>
      </nav>
    )
  }

  return (
    <div className='@container/pagination min-w-0'>
      <div className='flex min-w-0 flex-wrap items-center justify-end gap-2 @xl/pagination:gap-3'>
        <div className='flex shrink-0 items-baseline gap-1.5 text-xs font-medium whitespace-nowrap sm:text-sm'>
          <span className='text-muted-foreground'>{t('Total:')}</span>
          <span className='text-foreground tabular-nums'>
            {totalRows.toLocaleString()}
          </span>
        </div>

        <div className='flex shrink-0 items-center gap-1.5 @lg/pagination:gap-2'>
          <p className='text-muted-foreground hidden text-sm font-medium whitespace-nowrap @2xl/pagination:block'>
            {t('Rows per page')}
          </p>
          <Select
            items={PAGE_SIZE_SELECT_ITEMS}
            value={`${pageSize}`}
            onOpenChange={(open) => {
              if (open) selectFocus.current = null
            }}
            onValueChange={(value) => {
              if (value == null || Number(value) === pageSize) return
              paging.current = true
              table.setPageSize(Number(value))
            }}
          >
            <SelectTrigger
              aria-label={t('Rows per page')}
              className='text-foreground h-8 w-[64px] font-medium tabular-nums sm:w-[70px]'
            >
              <SelectValue placeholder={pageSize} />
            </SelectTrigger>
            <SelectContent
              side='top'
              alignItemWithTrigger={false}
              finalFocus={() => selectFocus.current ?? true}
            >
              <SelectGroup>
                {PAGE_SIZE_OPTIONS.map((pageSize) => (
                  <SelectItem key={pageSize} value={`${pageSize}`}>
                    {pageSize}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className='flex min-w-0 items-center gap-1 @max-md/pagination:ml-auto @lg/pagination:gap-1.5 @xl/pagination:gap-2'>
          <Button
            variant='outline'
            className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/50 size-8 p-0 @max-lg/pagination:hidden'
            onClick={() => goToPage(0)}
            disabled={!table.getCanPreviousPage()}
          >
            <span className='sr-only'>{t('Go to first page')}</span>
            <DoubleArrowLeftIcon className='h-4 w-4' />
          </Button>
          <Button
            variant='outline'
            className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/50 size-8 p-0'
            onClick={() => goToPage(pagination.pageIndex - 1)}
            disabled={!table.getCanPreviousPage()}
          >
            <span className='sr-only'>{t('Go to previous page')}</span>
            <ChevronLeftIcon className='h-4 w-4' />
          </Button>

          <span
            className='px-1 text-xs whitespace-nowrap tabular-nums @md/pagination:hidden'
            aria-live='polite'
          >
            {currentPage} / {Math.max(1, totalPages)}
          </span>

          {pageItems.map(({ page: pageNumber, key }) => (
            <div key={key} className='hidden items-center @md/pagination:flex'>
              {pageNumber === '...' ? (
                <span className='text-muted-foreground px-0.5 text-sm @lg/pagination:px-1'>
                  ...
                </span>
              ) : (
                <Button
                  aria-current={currentPage === pageNumber ? 'page' : undefined}
                  variant={currentPage === pageNumber ? 'default' : 'outline'}
                  className={cn(
                    'h-8 min-w-8 px-2 tabular-nums',
                    currentPage === pageNumber
                      ? 'font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  onClick={() => goToPage((pageNumber as number) - 1)}
                >
                  <span className='sr-only'>
                    {t('Go to page {{page}}', { page: pageNumber })}
                  </span>
                  {pageNumber}
                </Button>
              )}
            </div>
          ))}

          <Button
            variant='outline'
            className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/50 size-8 p-0'
            onClick={() => goToPage(pagination.pageIndex + 1)}
            disabled={!table.getCanNextPage()}
          >
            <span className='sr-only'>{t('Go to next page')}</span>
            <ChevronRightIcon className='h-4 w-4' />
          </Button>
          <Button
            variant='outline'
            className='text-muted-foreground hover:text-foreground disabled:text-muted-foreground/50 size-8 p-0 @max-lg/pagination:hidden'
            onClick={() => goToPage(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
          >
            <span className='sr-only'>{t('Go to last page')}</span>
            <DoubleArrowRightIcon className='h-4 w-4' />
          </Button>
        </div>
      </div>
    </div>
  )
}
