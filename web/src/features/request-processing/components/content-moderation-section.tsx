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
import type {
  ColumnDef,
  OnChangeFn,
  PaginationState,
  Updater,
} from '@tanstack/react-table'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTablePage, useDataTable } from '@/components/data-table'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { StatusBadge } from '@/components/status-badge'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { getGroups } from '@/features/channels/api'
import dayjs from '@/lib/dayjs'
import {
  getServerErrorMessage,
  requireServerSuccess,
} from '@/lib/server-error-message'
import { useControllableState } from '@/lib/use-controllable-state'

import {
  getContentModerationSettings,
  listContentModerationViolations,
  saveContentModerationSettings,
  type ContentModerationSettings,
  type ContentModerationViolation,
} from '../api'
import { categoryLabel } from '../lib/category-label'
import { ViolationDetailsDialog } from './violation-details-dialog'
import { ViolationFiltersBar, type ViolationFilters } from './violation-filters'

const SETTINGS_QUERY_KEY = ['content-moderation-settings']
const VIOLATIONS_QUERY_KEY = ['content-moderation-violations']
const PAGE_SIZE = 20
const EMPTY_VIOLATIONS: ContentModerationViolation[] = []

export function ContentModerationSection(props: {
  detailId?: number | null
  onDetailChange?: (id: number | null) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [filters, setFilters] = useState({
    page: 1,
    page_size: PAGE_SIZE,
    user_id: '',
    group: '',
    banned: '',
  })
  const [draftFilters, setDraftFilters] = useState<ViolationFilters>({
    user_id: '',
    group: '',
    banned: '',
  })
  const [detailId, setDetailId] = useControllableState<number | null>({
    prop: props.detailId,
    defaultProp: null,
    onChange: props.onDetailChange,
  })
  const [settingsDraft, setSettingsDraft] =
    useState<ContentModerationSettings | null>(null)

  const settingsQuery = useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: getContentModerationSettings,
  })
  const violationsQuery = useQuery({
    queryKey: [...VIOLATIONS_QUERY_KEY, filters],
    queryFn: () => listContentModerationViolations(filters),
  })
  const groupsQuery = useQuery({
    queryKey: ['groups'],
    queryFn: async () => requireServerSuccess(await getGroups()),
  })
  const currentSettings = settingsDraft ??
    settingsQuery.data ?? {
      enabled: true,
      ban_threshold: 0,
    }

  const saveSettingsMutation = useMutation({
    mutationFn: saveContentModerationSettings,
    onSuccess: (settings) => {
      setSettingsDraft(settings)
      queryClient.setQueryData(SETTINGS_QUERY_KEY, settings)
    },
  })

  const settingsDirty = Boolean(
    settingsQuery.data &&
    (currentSettings.enabled !== settingsQuery.data.enabled ||
      currentSettings.ban_threshold !== settingsQuery.data.ban_threshold)
  )

  const columns = useMemo<ColumnDef<ContentModerationViolation, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: t('Time'),
        cell: ({ row }) => (
          <span className='text-muted-foreground whitespace-nowrap tabular-nums'>
            {dayjs.unix(row.original.created_at).format('YYYY-MM-DD HH:mm:ss')}
          </span>
        ),
      },
      {
        accessorKey: 'username',
        header: t('User'),
        cell: ({ row }) => (
          <div className='flex flex-col break-words'>
            <span>{row.original.username}</span>
            <span className='text-muted-foreground text-xs'>
              {row.original.team_id > 0
                ? `${t('Team member')} #${row.original.team_member_id} · ${t('Team')} #${row.original.team_id}`
                : `#${row.original.user_id}`}
            </span>
          </div>
        ),
      },
      { accessorKey: 'group', header: t('Group') },
      { accessorKey: 'model', header: t('Model') },
      {
        accessorKey: 'categories',
        header: t('Categories'),
        cell: ({ row }) =>
          row.original.categories
            .map((category) => t(categoryLabel(category)))
            .join(', '),
      },
      {
        accessorKey: 'banned',
        header: t('Ban status'),
        cell: ({ row }) => (
          <StatusBadge
            label={row.original.banned ? t('Banned') : t('Not banned')}
            variant={row.original.banned ? 'danger' : 'success'}
            copyable={false}
          />
        ),
      },
      {
        id: 'details',
        header: '',
        cell: ({ row }) => (
          <Button
            variant='ghost'
            size='sm'
            onClick={() => {
              setDetailId(row.original.id)
            }}
          >
            {t('Details')}
          </Button>
        ),
      },
    ],
    [t, setDetailId]
  )

  const onPaginationChange: OnChangeFn<PaginationState> = (
    updater: Updater<PaginationState>
  ) => {
    if (violationsQuery.isFetching || violationsQuery.isError) return
    setFilters((previous) => {
      const current = {
        pageIndex: previous.page - 1,
        pageSize: previous.page_size,
      }
      const next = typeof updater === 'function' ? updater(current) : updater
      return {
        ...previous,
        page: next.pageSize === previous.page_size ? next.pageIndex + 1 : 1,
        page_size: next.pageSize,
      }
    })
  }
  const pagination = useMemo(
    () => ({ pageIndex: filters.page - 1, pageSize: filters.page_size }),
    [filters.page, filters.page_size]
  )
  const table = useDataTable({
    columns,
    data: violationsQuery.data?.items ?? EMPTY_VIOLATIONS,
    getRowId: (entry) => String(entry.id),
    totalCount: violationsQuery.data?.total ?? 0,
    pagination,
    onPaginationChange,
    enableRowSelection: false,
    manualFiltering: true,
    manualPagination: true,
  }).table

  const applyFilters = () => {
    setFilters((previous) => ({ ...previous, ...draftFilters, page: 1 }))
  }

  const retryViolations = () => void violationsQuery.refetch()

  let settingsContent = <LoadingState />
  if (settingsQuery.isError) {
    settingsContent = (
      <ErrorState
        description={getServerErrorMessage(settingsQuery.error)}
        onRetry={() => void settingsQuery.refetch()}
      />
    )
  } else if (settingsQuery.data) {
    settingsContent = (
      <form
        className='mt-3 flex flex-wrap items-end gap-4'
        onSubmit={(event) => {
          event.preventDefault()
          saveSettingsMutation.mutate(currentSettings)
        }}
      >
        <Field className='min-w-64' orientation='horizontal'>
          <Switch
            id='content-moderation-enabled'
            checked={currentSettings.enabled}
            disabled={saveSettingsMutation.isPending}
            onCheckedChange={(enabled) =>
              setSettingsDraft({ ...currentSettings, enabled })
            }
          />
          <div className='grid gap-1'>
            <FieldLabel htmlFor='content-moderation-enabled'>
              {t('Enable violation tracking')}
            </FieldLabel>
            <FieldDescription>
              {t(
                'Track violations, retain eligible evidence, and apply automatic bans.'
              )}
            </FieldDescription>
          </div>
        </Field>
        <Field className='w-56'>
          <FieldLabel htmlFor='content-moderation-ban-threshold'>
            {t('Ban after violations')}
          </FieldLabel>
          <Input
            id='content-moderation-ban-threshold'
            type='number'
            min={0}
            max={100000}
            step={1}
            value={currentSettings.ban_threshold}
            disabled={saveSettingsMutation.isPending}
            onChange={(event) => {
              const value = Number(event.target.value)
              if (
                Number.isSafeInteger(value) &&
                value >= 0 &&
                value <= 100000
              ) {
                setSettingsDraft({
                  ...currentSettings,
                  ban_threshold: value,
                })
              }
            }}
          />
          <FieldDescription>
            {t('Set to 0 to disable automatic bans.')}
          </FieldDescription>
        </Field>
        <Button
          type='button'
          variant='outline'
          disabled={!settingsDirty || saveSettingsMutation.isPending}
          onClick={() => {
            if (settingsQuery.data) setSettingsDraft(settingsQuery.data)
          }}
        >
          {t('Reset')}
        </Button>
        <Button
          type='submit'
          disabled={!settingsDirty || saveSettingsMutation.isPending}
        >
          {saveSettingsMutation.isPending ? (
            <Spinner data-icon='inline-start' />
          ) : null}
          {saveSettingsMutation.isPending ? t('Saving...') : t('Save Changes')}
        </Button>
        {saveSettingsMutation.isError && (
          <p className='text-destructive w-full text-sm' role='alert'>
            {getServerErrorMessage(saveSettingsMutation.error)}
          </p>
        )}
      </form>
    )
  }

  return (
    <div className='flex min-h-0 flex-col gap-4'>
      <section className='bg-card rounded-panel shadow-panel p-4 md:p-5'>
        <h2 className='text-lg font-semibold'>{t('Violation handling')}</h2>
        {settingsContent}
      </section>

      <section className='flex min-h-0 flex-1 flex-col gap-3'>
        <DataTablePage
          table={table}
          columns={columns}
          isLoading={violationsQuery.isPending}
          isFetching={violationsQuery.isFetching}
          loadError={
            violationsQuery.isError ? { onRetry: retryViolations } : undefined
          }
          emptyTitle={t('No violation records')}
          hideMobile
          className='min-h-0'
          toolbar={
            <div className='space-y-3'>
              <h2 className='text-lg font-semibold'>
                {t('Violation records')}
              </h2>
              <ViolationFiltersBar
                groups={groupsQuery.data?.data ?? []}
                groupsLoading={groupsQuery.isPending}
                filters={draftFilters}
                onChange={setDraftFilters}
                onApply={applyFilters}
                isFetching={violationsQuery.isFetching}
              />
            </div>
          }
        />
      </section>

      <ViolationDetailsDialog
        id={detailId}
        open={detailId !== null}
        onOpenChange={(open) => {
          if (!open) setDetailId(null)
        }}
      />
    </div>
  )
}
