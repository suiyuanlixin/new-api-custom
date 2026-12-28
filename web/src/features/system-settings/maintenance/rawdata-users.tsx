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
import { useQuery } from '@tanstack/react-query'
import type { SortingState } from '@tanstack/react-table'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DataTablePagination,
  DataTableColumnHeader,
  DataTableToolbar,
  StaticDataTable,
  TruncatedCell,
  useDataTable,
} from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

type RawdataUser = {
  id: number
  username: string
  display_name: string
  group: string
  allow_data_collection: boolean
}

type RawdataUserPage = {
  items: RawdataUser[]
  total: number
  page: number
  page_size: number
}

const EMPTY_USERS: RawdataUser[] = []
const SORT_COLUMNS = ['id', 'username', 'allow_data_collection'].map(
  (accessorKey) => ({ accessorKey, enableHiding: false })
)

export function RawdataUsers() {
  const { t } = useTranslation()
  const titleId = useId()
  const [keyword, setKeyword] = useState('')
  const [sorting, setSorting] = useState<SortingState>([])
  const sort = sorting[0]
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 })
  const users = useQuery({
    queryKey: ['rawdata-users', keyword, pagination, sorting],
    queryFn: async ({ signal }) => {
      const response = await api.get<{
        success: boolean
        data: RawdataUserPage
      }>('/api/option/rawdata/users', {
        params: {
          keyword,
          p: pagination.pageIndex + 1,
          page_size: pagination.pageSize,
          ...(sort
            ? { sort_by: sort.id, sort_order: sort.desc ? 'desc' : 'asc' }
            : {}),
        },
        signal,
      })
      return requireServerSuccess(response.data).data
    },
  })
  const { table } = useDataTable({
    data: users.data?.items ?? EMPTY_USERS,
    columns: SORT_COLUMNS,
    manualSorting: true,
    sorting,
    onSortingChange: (value) => {
      setSorting(value)
      setPagination((previous) => ({ ...previous, pageIndex: 0 }))
    },
    getRowId: (user) => String(user.id),
    enableRowSelection: false,
    totalCount: users.data?.total ?? 0,
    manualPagination: true,
    manualFiltering: true,
    pagination,
    onPaginationChange: setPagination,
    globalFilter: keyword,
    onGlobalFilterChange: (value) => {
      setKeyword(value)
      setPagination((previous) => ({ ...previous, pageIndex: 0 }))
    },
    columnFilters: [],
    columnVisibilityStorageKey: false,
    columnSizingStorageKey: false,
    ensurePageInRange: (count) => {
      if (
        users.isSuccess &&
        !users.isFetching &&
        pagination.pageIndex >= Math.max(1, count)
      ) {
        setPagination((previous) => ({
          ...previous,
          pageIndex: Math.max(0, count - 1),
        }))
      }
    },
  })

  const idColumn = table.getColumn('id')
  const userColumn = table.getColumn('username')
  const collectionColumn = table.getColumn('allow_data_collection')

  return (
    <div
      role='group'
      aria-labelledby={titleId}
      className='bg-card rounded-panel shadow-panel flex min-w-0 flex-col gap-4 p-4 md:p-5'
    >
      <div>
        <h4 id={titleId} className='font-medium'>
          {t('User collection status')}
        </h4>
        <p className='text-muted-foreground mt-1 text-sm'>
          {t(
            'View user collection preferences. Recording also requires Rawdata to be enabled and the model and group to match. Only users can change their own preference.'
          )}
        </p>
      </div>
      <DataTableToolbar
        table={table}
        hideViewOptions
        searchPlaceholder={t('Search by user ID, username or display name')}
        searchDebounceMs={300}
        preActions={
          <Button
            type='button'
            variant='outline'
            disabled={users.isFetching}
            onClick={() => void users.refetch()}
          >
            {t('Refresh')}
          </Button>
        }
      />
      <div aria-busy={users.isFetching} className='min-w-0 space-y-3'>
        {users.isPending && <Skeleton className='h-32 w-full' />}
        {users.isError && (
          <ErrorState
            title={t('Failed to load user collection status')}
            onRetry={() => void users.refetch()}
          />
        )}
        {users.isSuccess && (
          <>
            <StaticDataTable
              data={users.data.items}
              getRowKey={(user) => user.id}
              tableClassName='table-fixed'
              tableProps={{ 'aria-label': t('User collection status') }}
              emptyContent={
                <EmptyState title={t('No users found')} className='min-h-28' />
              }
              columns={[
                {
                  id: 'id',
                  header: idColumn ? (
                    <DataTableColumnHeader
                      column={idColumn}
                      title={t('User ID')}
                    />
                  ) : (
                    t('User ID')
                  ),
                  className: 'w-20',
                  cell: (user) => String(user.id),
                },
                {
                  id: 'user',
                  header: userColumn ? (
                    <DataTableColumnHeader
                      column={userColumn}
                      title={t('User')}
                    />
                  ) : (
                    t('User')
                  ),
                  cell: (user) => (
                    <div className='min-w-0 space-y-1'>
                      <TruncatedCell tabIndex={0} className='font-medium'>
                        {user.display_name || user.username}
                      </TruncatedCell>
                      {user.display_name && (
                        <TruncatedCell
                          tabIndex={0}
                          className='text-muted-foreground text-xs'
                        >
                          {user.username}
                        </TruncatedCell>
                      )}
                      <TruncatedCell
                        tabIndex={0}
                        className='text-muted-foreground text-xs'
                      >
                        {t('Group')}: {user.group}
                      </TruncatedCell>
                    </div>
                  ),
                },
                {
                  id: 'collection',
                  header: collectionColumn ? (
                    <DataTableColumnHeader
                      column={collectionColumn}
                      title={t('Collection status')}
                    />
                  ) : (
                    t('Collection status')
                  ),
                  className: 'w-32 sm:w-40',
                  cell: (user) => (
                    <div>
                      <Badge
                        variant={
                          user.allow_data_collection ? 'default' : 'secondary'
                        }
                        className='h-auto max-w-full text-center whitespace-normal'
                      >
                        {user.allow_data_collection
                          ? t('Collection enabled')
                          : t('Collection disabled')}
                      </Badge>
                    </div>
                  ),
                },
              ]}
            />
            <nav aria-label={t('Page')} className='min-w-0 pt-1'>
              <DataTablePagination table={table} />
            </nav>
          </>
        )}
      </div>
    </div>
  )
}
