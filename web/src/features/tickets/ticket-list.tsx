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
import { Link } from '@tanstack/react-router'
import type {
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
} from '@tanstack/react-table'
import { MessagesSquare } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTablePage, useDataTable } from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { formatTimestamp } from '@/lib/format'

import {
  ticketQueryOptions,
  type Ticket,
  type TicketClient,
  type TicketPage,
  type TicketStatus,
} from './api'

const statusLabels = {
  awaiting_staff: 'Awaiting support reply',
  awaiting_user: 'Awaiting user reply',
  closed: 'Closed',
} as const
const statusColors = {
  awaiting_staff: 'warning',
  awaiting_user: 'info',
  closed: 'neutral',
} as const

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const { t } = useTranslation()
  return (
    <StatusBadge
      variant={statusColors[status]}
      copyable={false}
      label={t(statusLabels[status])}
    />
  )
}
export function TicketList({
  client,
  onCreate,
}: {
  client: TicketClient
  onCreate: () => void
}) {
  const { t } = useTranslation()
  const admin = client.scope === 'admin'
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<ColumnFiltersState>(
    admin ? [{ id: 'status', value: ['awaiting_staff'] }] : []
  )
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const status =
    (
      filters.find((f) => f.id === 'status')?.value as string[] | undefined
    )?.[0] ?? ''
  const query = useQuery({
    ...ticketQueryOptions,
    queryKey: [...client.key, 'list', status, search, pagination],
    queryFn: ({ signal }) =>
      client.request<TicketPage>('', {
        signal,
        params: {
          status,
          search,
          p: pagination.pageIndex + 1,
          page_size: pagination.pageSize,
        },
      }),
  })
  const page =
    query.isSuccess && query.isFetchedAfterMount ? query.data : undefined
  const columns = useMemo<ColumnDef<Ticket>[]>(
    () => [
      {
        accessorKey: 'id',
        header: t('Ticket number'),
        cell: ({ row }) => `#${row.original.id}`,
      },
      {
        accessorKey: 'title',
        header: t('Title'),
        meta: { mobileTitle: true },
        cell: ({ row }) => (
          <Link
            className='text-foreground hover:text-primary block max-w-[32rem] truncate font-medium underline-offset-4 hover:underline'
            to={admin ? '/manage-tickets' : '/tickets'}
            search={{ ticket: row.original.id }}
          >
            {row.original.title}
          </Link>
        ),
      },
      ...(admin
        ? [{ accessorKey: 'username', header: t('Submitted by') }]
        : []),
      {
        accessorKey: 'status',
        header: t('Status'),
        meta: { mobileBadge: true },
        cell: ({ row }) => <TicketStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'updated_at',
        header: t('Last updated'),
        cell: ({ row }) => formatTimestamp(row.original.updated_at),
      },
    ],
    [admin, t]
  )
  const { table } = useDataTable({
    columns,
    data: page?.items ?? [],
    manualPagination: true,
    manualFiltering: true,
    enableSorting: false,
    pagination,
    totalCount: page?.total ?? 0,
    onPaginationChange: setPagination,
    globalFilter: search,
    onGlobalFilterChange: (value) => {
      setSearch(value)
      setPagination((p) => ({ ...p, pageIndex: 0 }))
    },
    columnFilters: filters,
    onColumnFiltersChange: (value) => {
      setFilters(value)
      setPagination((p) => ({ ...p, pageIndex: 0 }))
    },
  })
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />
  if (!admin && page && !page.total && !search && !status) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title={t('No support tickets yet')}
        description={t('Your conversations with support will appear here.')}
        action={
          <Button onClick={onCreate}>{t('Create your first ticket')}</Button>
        }
      />
    )
  }
  return (
    <DataTablePage
      table={table}
      columns={columns}
      isLoading={!page}
      isFetching={query.isFetching}
      emptyTitle={t('No matching tickets')}
      emptyDescription={t('Try a different status or search term.')}
      toolbarProps={{
        searchPlaceholder: t('Search ticket number or title'),
        searchDebounceMs: 300,
        filters: [
          {
            columnId: 'status',
            title: t('Status'),
            singleSelect: true,
            options: Object.entries(statusLabels).map(([value, label]) => ({
              value,
              label: t(label),
            })),
          },
        ],
      }}
    />
  )
}
