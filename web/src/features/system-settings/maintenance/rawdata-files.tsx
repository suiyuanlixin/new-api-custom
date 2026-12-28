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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import {
  DataTablePagination,
  DataTableToolbar,
  StaticDataTable,
  TruncatedCell,
  useDataTable,
} from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { ModelSelector } from '@/components/model-group-selector'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { toIntlLocale } from '@/i18n/languages'
import { formatBytes, formatNumber } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'

import {
  deleteRawdataFiles,
  downloadRawdataFile,
  listRawdataFiles,
  type RawdataFile,
} from './rawdata-files-api'

const QUERY_KEY = ['rawdata-files']
const EMPTY_FILES: RawdataFile[] = []

export function RawdataFiles() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const titleId = useId()
  const dateId = useId()
  const queryClient = useQueryClient()
  const [date, setDate] = useState('')
  const [model, setModel] = useState('')
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize: 20 })
  const [rowSelection, setRowSelection] = useState({})
  const [pendingDelete, setPendingDelete] = useState<RawdataFile[]>([])
  const files = useQuery({
    queryKey: [...QUERY_KEY, date, model, pagination],
    queryFn: () =>
      listRawdataFiles(
        date,
        model,
        pagination.pageIndex + 1,
        pagination.pageSize
      ),
  })
  useEffect(() => {
    if (
      model &&
      files.isSuccess &&
      !files.isFetching &&
      !files.data.models.includes(model)
    ) {
      setModel('')
      setPagination((previous) => ({ ...previous, pageIndex: 0 }))
      setRowSelection({})
    }
  }, [model, files.isSuccess, files.isFetching, files.data])
  const { table } = useDataTable({
    data: files.data?.items ?? EMPTY_FILES,
    columns: [],
    getRowId: (file) => file.id,
    enableRowSelection: true,
    rowSelection,
    onRowSelectionChange: setRowSelection,
    totalCount: files.data?.total ?? 0,
    manualPagination: true,
    pagination,
    onPaginationChange: (update) => {
      setPagination(update)
      setRowSelection({})
    },
    columnFilters: [],
    columnVisibilityStorageKey: false,
    columnSizingStorageKey: false,
    ensurePageInRange: (count) => {
      if (
        files.isSuccess &&
        !files.isFetching &&
        pagination.pageIndex >= Math.max(1, count)
      ) {
        setPagination((previous) => ({
          ...previous,
          pageIndex: Math.max(0, count - 1),
        }))
        setRowSelection({})
      }
    },
  })
  const deletion = useMutation({
    mutationFn: (items: RawdataFile[]) =>
      deleteRawdataFiles(items.map((file) => file.id)),
    onSuccess: async (result) => {
      if (result.deleted.length) {
        toast.success(
          t('Deleted {{count}} Rawdata files', { count: result.deleted.length })
        )
      }
      if (result.missing.length) {
        toast.info(
          t('{{count}} Rawdata files were already removed', {
            count: result.missing.length,
          })
        )
      }
      if (result.failed.length) {
        toast.error(
          t('Could not delete {{count}} Rawdata files. You can retry.', {
            count: result.failed.length,
          })
        )
      }
      setPendingDelete((previous) =>
        previous.filter((file) => result.failed.includes(file.id))
      )
      setRowSelection(Object.fromEntries(result.failed.map((id) => [id, true])))
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    },
    onError: (error) =>
      handleServerError(error, t('Failed to delete Rawdata files')),
  })
  const download = useMutation({
    mutationFn: downloadRawdataFile,
    onError: (error) =>
      handleServerError(error, t('Failed to download Rawdata file')),
  })
  const selected = table.getSelectedRowModel().rows.map((row) => row.original)
  const busy = files.isFetching || deletion.isPending

  return (
    <div
      role='group'
      aria-labelledby={titleId}
      className='bg-card rounded-panel shadow-panel flex min-w-0 flex-col gap-4 p-4 md:p-5'
    >
      <div>
        <h4 id={titleId} className='font-medium'>
          {t('Rawdata files')}
        </h4>
        <p className='text-muted-foreground mt-1 text-sm'>
          {t(
            'Manage JSON and JSONL files on this server. Dates use UTC; deletion is permanent.'
          )}
        </p>
      </div>
      <DataTableToolbar
        table={table}
        hideViewOptions
        customSearch={
          <div className='flex min-w-0 items-center gap-2'>
            <Label
              htmlFor={dateId}
              className='text-muted-foreground shrink-0 text-xs'
            >
              {t('Date')} (UTC)
            </Label>
            <Input
              id={dateId}
              type='date'
              className='w-auto min-w-0'
              value={date}
              disabled={deletion.isPending}
              onChange={(event) => {
                setDate(event.target.value)
                setPagination((previous) => ({ ...previous, pageIndex: 0 }))
                setRowSelection({})
              }}
            />
          </div>
        }
        additionalSearch={
          <ModelSelector
            aria-label={t('Model')}
            selectedModel={model}
            models={(files.data?.models ?? []).map((name) => ({
              value: name,
              label: name,
            }))}
            disabled={deletion.isPending || files.isPending || files.isError}
            showLabel
            searchOnMobile
            className='w-auto max-w-full min-w-0 justify-start px-3 [&>span]:text-sm'
            optionLabelClassName='text-sm'
            popupClassName='w-max min-w-[var(--anchor-width)] max-w-[min(48rem,calc(100vw-2rem))] sm:w-max'
            onModelChange={(value) => {
              setModel(value)
              setPagination((previous) => ({ ...previous, pageIndex: 0 }))
              setRowSelection({})
            }}
          />
        }
        hasAdditionalFilters={Boolean(date || model)}
        onReset={() => {
          if (deletion.isPending) return
          setDate('')
          setModel('')
          setPagination((previous) => ({ ...previous, pageIndex: 0 }))
          setRowSelection({})
        }}
        preActions={
          <>
            <Button
              type='button'
              variant='outline'
              disabled={busy}
              onClick={() => {
                setRowSelection({})
                void files.refetch()
              }}
            >
              {t('Refresh')}
            </Button>
            <Button
              type='button'
              variant='destructive'
              disabled={busy || files.isError || !selected.length}
              onClick={() => setPendingDelete(selected)}
            >
              {t('Delete selected')} ({formatNumber(selected.length, locale)})
            </Button>
          </>
        }
      />
      <div aria-busy={files.isFetching} className='min-w-0 space-y-3'>
        {files.isPending && <Skeleton className='h-32 w-full' />}
        {files.isError && (
          <ErrorState
            title={t('Failed to list Rawdata files')}
            onRetry={() => void files.refetch()}
          />
        )}
        {files.isSuccess && (
          <>
            <p className='text-muted-foreground text-sm'>
              {t('Total Log Size')}:{' '}
              {formatBytes(files.data.total_size, locale)}
            </p>
            <StaticDataTable
              data={files.data.items}
              getRowKey={(file) => file.id}
              tableClassName='table-fixed'
              tableProps={{ 'aria-label': t('Rawdata files') }}
              emptyContent={
                <EmptyState
                  title={t('No Rawdata files')}
                  className='min-h-28'
                />
              }
              columns={[
                {
                  id: 'select',
                  className: 'w-12',
                  header: (
                    <Checkbox
                      aria-label={t('Select all files on this page')}
                      checked={table.getIsAllPageRowsSelected()}
                      indeterminate={table.getIsSomePageRowsSelected()}
                      disabled={busy || !files.data.items.length}
                      onCheckedChange={(checked) =>
                        table.toggleAllPageRowsSelected(checked)
                      }
                    />
                  ),
                  cell: (file) => (
                    <Checkbox
                      aria-label={t('Select {{name}}', { name: file.name })}
                      checked={table.getRow(file.id).getIsSelected()}
                      disabled={busy}
                      onCheckedChange={(checked) =>
                        table.getRow(file.id).toggleSelected(checked)
                      }
                    />
                  ),
                },
                {
                  id: 'file',
                  header: t('File name'),
                  cell: (file) => (
                    <div className='min-w-0 space-y-1'>
                      <TruncatedCell
                        tabIndex={0}
                        className='text-sm font-medium'
                      >
                        {file.model}
                      </TruncatedCell>
                      <Badge variant='outline'>
                        {file.name.endsWith('.jsonl') ? 'JSONL' : 'JSON'}
                      </Badge>
                      <TruncatedCell tabIndex={0} className='font-mono text-xs'>
                        {file.name}
                      </TruncatedCell>
                      <p className='text-muted-foreground text-xs whitespace-normal'>
                        {file.created_at.slice(0, 19).replace('T', ' ')} UTC
                      </p>
                      <p className='text-muted-foreground text-xs'>
                        {formatBytes(file.size, locale)}
                      </p>
                    </div>
                  ),
                },
                {
                  id: 'actions',
                  header: t('Actions'),
                  className: 'w-36 sm:w-44',
                  cell: (file) => (
                    <div className='flex flex-wrap gap-2'>
                      <Button
                        type='button'
                        size='sm'
                        variant='outline'
                        disabled={download.isPending || deletion.isPending}
                        onClick={() => download.mutate(file)}
                      >
                        {download.isPending &&
                        download.variables?.id === file.id
                          ? t('Downloading...')
                          : t('Download')}
                      </Button>
                      <Button
                        type='button'
                        size='sm'
                        variant='destructive'
                        disabled={busy}
                        onClick={() => setPendingDelete([file])}
                      >
                        {t('Delete')}
                      </Button>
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
      <ConfirmDialog
        open={pendingDelete.length > 0}
        onOpenChange={(open) => {
          if (!open && !deletion.isPending) setPendingDelete([])
        }}
        title={t('Delete Rawdata files')}
        destructive
        isLoading={deletion.isPending}
        desc={t(
          'Permanently delete these {{count}} Rawdata files? This cannot be undone.',
          { count: pendingDelete.length }
        )}
        confirmText={deletion.isPending ? t('Deleting...') : t('Delete')}
        handleConfirm={() => deletion.mutate(pendingDelete)}
      >
        <ul className='max-h-40 space-y-1 overflow-y-auto font-mono text-xs break-all'>
          {pendingDelete.map((file) => (
            <li key={file.id}>{file.id}</li>
          ))}
        </ul>
      </ConfirmDialog>
    </div>
  )
}
