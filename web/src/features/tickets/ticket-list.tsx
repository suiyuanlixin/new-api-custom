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
import { Delete02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type {
  ColumnDef,
  ColumnFiltersState,
  PaginationState,
  RowSelectionState,
} from '@tanstack/react-table'
import { MessagesSquare } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  DataTablePage,
  DataTableBulkActions,
  useDataTable,
} from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { formatTimestamp } from '@/lib/format'

import {
  ticketQueryOptions,
  type Ticket,
  type TicketClient,
  type TicketPage,
  type TicketStatus,
} from './api'
import { TicketDeleteDialog } from './ticket-delete-dialog'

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
  const [selection, setSelection] = useState<RowSelectionState>({})
  const [deleting, setDeleting] = useState<Ticket[] | null>(null)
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
      ...(admin
        ? [
            {
              id: 'select',
              enableHiding: false,
              enableSorting: false,
              header: ({ table }) => (
                <Checkbox
                  checked={table.getIsAllPageRowsSelected()}
                  indeterminate={table.getIsSomePageRowsSelected()}
                  onCheckedChange={(checked) =>
                    table.toggleAllPageRowsSelected(Boolean(checked))
                  }
                  aria-label={t('Select all')}
                />
              ),
              cell: ({ row }) => (
                <Checkbox
                  checked={row.getIsSelected()}
                  onCheckedChange={(checked) =>
                    row.toggleSelected(Boolean(checked))
                  }
                  aria-label={t('Select {{name}}', {
                    name: row.original.title,
                  })}
                />
              ),
            } satisfies ColumnDef<Ticket>,
          ]
        : []),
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
            {...client.route}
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
      ...(admin
        ? [
            {
              id: 'actions',
              header: t('Actions'),
              enableHiding: false,
              cell: ({ row }) => (
                <Button
                  variant='destructive'
                  size='sm'
                  onClick={() => setDeleting([row.original])}
                  aria-label={t('Delete {{name}}', {
                    name: row.original.title,
                  })}
                >
                  <HugeiconsIcon
                    icon={Delete02Icon}
                    aria-hidden='true'
                    data-icon='inline-start'
                  />
                  {t('Delete')}
                </Button>
              ),
            } satisfies ColumnDef<Ticket>,
          ]
        : []),
      {
        accessorKey: 'updated_at',
        header: t('Last updated'),
        cell: ({ row }) => formatTimestamp(row.original.updated_at),
      },
    ],
    [admin, client.route, t]
  )
  const { table } = useDataTable({
    columns,
    getRowId: (ticket) => String(ticket.id),
    enableRowSelection: admin,
    rowSelection: selection,
    onRowSelectionChange: setSelection,
    data: page?.items ?? [],
    manualPagination: true,
    manualFiltering: true,
    enableSorting: false,
    pagination,
    totalCount: page?.total ?? 0,
    onPaginationChange: (value) => {
      setSelection({})
      setPagination(value)
    },
    globalFilter: search,
    onGlobalFilterChange: (value) => {
      setSelection({})
      setSearch(value)
      setPagination((p) => ({ ...p, pageIndex: 0 }))
    },
    columnFilters: filters,
    onColumnFiltersChange: (value) => {
      setSelection({})
      setFilters(value)
      setPagination((p) => ({ ...p, pageIndex: 0 }))
    },
  })
  if (query.isError) {
    return (
      <ErrorState
        className='rounded-panel bg-card shadow-panel'
        onRetry={() => void query.refetch()}
      />
    )
  }
  if (!admin && page && !page.total && !search && !status) {
    return (
      <EmptyState
        className='rounded-panel bg-card shadow-panel'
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
    <>
      <DataTablePage
        showMobileBulkActions
        mobileProps={{ enableRowSelection: admin }}
        bulkActions={
          admin &&
          page && (
            <DataTableBulkActions
              table={table}
              entityName={t('Support tickets')}
              placement='sticky'
            >
              <Button
                variant='destructive'
                size='sm'
                onClick={() =>
                  setDeleting(
                    table.getSelectedRowModel().rows.map((row) => row.original)
                  )
                }
              >
                <HugeiconsIcon
                  icon={Delete02Icon}
                  aria-hidden='true'
                  data-icon='inline-start'
                />
                {t('Delete selected')}
              </Button>
            </DataTableBulkActions>
          )
        }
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
      {admin && deleting && (
        <TicketDeleteDialog
          client={client}
          tickets={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            setSelection({})
            setPagination((p) => ({
              ...p,
              pageIndex: Math.min(
                p.pageIndex,
                Math.max(
                  0,
                  Math.ceil(
                    ((page?.total ?? 0) - deleting.length) / p.pageSize
                  ) - 1
                )
              ),
            }))
          }}
        />
      )}
    </>
  )
}
