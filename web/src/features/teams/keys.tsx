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
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTablePage } from '@/components/data-table'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { WorkspaceKeyDrawer } from '@/features/keys/components/api-keys-mutate-drawer'
import type { ApiKey } from '@/features/keys/types'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { api } from '@/lib/api'
import { formatQuota, formatTimestamp } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import {
  useTeamAction,
  useTeamData,
  type TeamKey,
  type TeamOverview,
} from './api'

const emptyKeys: TeamKey[] = []
export function TeamKeys({ info }: { info: TeamOverview }) {
  const { t } = useTranslation()
  const { team, role } = info
  const uid = useAuthStore((s) => s.auth.user?.id)
  const base = `/${team.id}`
  const query = useTeamData<TeamKey[]>(`${base}/view/keys`)
  const action = useTeamAction()
  const { copyToClipboard } = useCopyToClipboard()
  const [open, setOpen] = useState(false)
  const [del, setDel] = useState<TeamKey | null>(null)
  const [secret, setSecret] = useState<{ id: number; value: string } | null>(
    null
  )
  const [edit, setEdit] = useState<TeamKey | null>(null)
  const [kind, setKind] = useState('member')
  async function read(k: TeamKey, copy: boolean) {
    if (!copy && secret?.id === k.id) {
      setSecret(null)
      return
    }
    try {
      const result = requireServerSuccess(
        (
          await api.post(`/api/teams${base}/keys`, {
            action: 'read',
            ids: [k.id],
          })
        ).data
      )
      const value = result.data[k.id]
      if (copy) await copyToClipboard(value)
      else setSecret({ id: k.id, value })
    } catch (err) {
      setSecret(null)
      handleServerError(err)
    }
  }
  const columns: ColumnDef<TeamKey>[] = [
    {
      id: 'name',
      header: t('Name'),
      meta: { mobileTitle: true },
      cell: ({ row: { original: k } }) => (
        <>
          <strong>{k.name}</strong>
          <p>{k.kind === 'project' ? t('Project key') : t('Member key')}</p>
        </>
      ),
    },
    {
      id: 'quota',
      header: t('Remaining quota'),
      cell: ({ row: { original: k } }) =>
        k.quota_limit === null
          ? t('Unlimited')
          : formatQuota(k.quota_limit - k.used_quota, t),
    },
    {
      id: 'expiry',
      header: t('Expiration Time'),
      cell: ({ row: { original: k } }) =>
        k.expired_time > 0
          ? formatTimestamp(k.expired_time)
          : t('Never expires'),
    },
    {
      id: 'group',
      header: t('Group'),
      cell: ({ row: { original: k } }) => k.routing_group,
    },
    {
      id: 'key',
      header: t('API Key'),
      cell: ({ row: { original: k } }) => (
        <div className='flex max-w-80 flex-wrap gap-2'>
          <code className='break-all'>
            {secret?.id === k.id ? secret.value : k.masked}
          </code>
          {k.holder_id === uid && (
            <>
              <Button
                variant='ghost'
                size='sm'
                onClick={() => void read(k, false)}
              >
                {secret?.id === k.id ? t('Hide') : t('Reveal')}
              </Button>
              <Button
                variant='ghost'
                size='sm'
                onClick={() => void read(k, true)}
              >
                {t('Copy')}
              </Button>
            </>
          )}
        </div>
      ),
    },
    {
      id: 'status',
      header: t('Status'),
      meta: { mobileBadge: true },
      cell: ({ row: { original: k } }) =>
        k.enabled ? t('Enabled') : t('Disabled'),
    },
    {
      id: 'actions',
      header: t('Actions'),
      cell: ({ row: { original: k } }) => {
        if (
          role === 'member' &&
          (!team.member_keys ||
            k.kind !== 'member' ||
            k.creator_id !== uid ||
            k.holder_id !== uid)
        ) {
          return null
        }
        return (
          <div className='flex flex-wrap gap-2'>
            <Button
              variant='outline'
              size='sm'
              disabled={action.isPending}
              onClick={() =>
                action.mutate({
                  path: `${base}/keys`,
                  data: {
                    action: k.enabled ? 'disable' : 'enable',
                    ids: [k.id],
                  },
                })
              }
            >
              {k.enabled ? t('Disable') : t('Enable')}
            </Button>
            <Button
              variant='outline'
              size='sm'
              onClick={() => {
                setEdit(k)
                setOpen(true)
              }}
            >
              {t('Edit')}
            </Button>
            <Button variant='ghost' size='sm' onClick={() => setDel(k)}>
              {t('Delete')}
            </Button>
          </div>
        )
      },
    },
  ]
  const table = useReactTable({
    data: query.data ?? emptyKeys,
    columns,
    getRowId: (k) => String(k.id),
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  })
  const formRow: ApiKey | undefined = edit
    ? {
        id: edit.id,
        name: edit.name,
        key: edit.masked,
        status: edit.enabled ? 1 : 2,
        group: edit.routing_group,
        expired_time: edit.expired_time,
        created_time: edit.created_at,
        accessed_time: 0,
        auto_groups: edit.auto_groups,
        cross_group_retry: edit.cross_group_retry,
        allow_ips: edit.allow_ips,
        model_limits: edit.model_limits,
        model_limits_enabled: !!edit.model_limits,
        allow_user_quota_query: false,
        used_quota: edit.used_quota,
        unlimited_quota: edit.quota_limit === null,
        remain_quota:
          edit.quota_limit === null ? 0 : edit.quota_limit - edit.used_quota,
      }
    : undefined
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />
  if (!query.data) return <LoadingState />
  return (
    <div className='space-y-4'>
      {!info.relay_enabled && (
        <p className='text-muted-foreground'>{t('Team relay is disabled')}</p>
      )}
      {(role !== 'member' || team.member_keys) && (
        <Button
          onClick={() => {
            setKind('member')
            setEdit(null)
            setOpen(true)
          }}
        >
          {t('Create API key')}
        </Button>
      )}
      <DataTablePage
        table={table}
        columns={columns}
        toolbarProps={null}
        showPagination={query.data.length > 10}
        emptyTitle={t('No data')}
      />
      {open && (
        <WorkspaceKeyDrawer
          open={open}
          onOpenChange={setOpen}
          currentRow={formRow}
          triggerRefresh={() => void query.refetch()}
          team={{
            id: team.id,
            kindPicker: !edit && (
              <div>
                <label>
                  {t('Key type')}
                  <NativeSelect
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    <NativeSelectOption value='member'>
                      {t('Member key')}
                    </NativeSelectOption>
                    {role !== 'member' && (
                      <NativeSelectOption value='project'>
                        {t('Project key')}
                      </NativeSelectOption>
                    )}
                  </NativeSelect>
                </label>
                <p className='text-muted-foreground text-sm'>
                  {t(
                    'When a member leaves, their member keys stop working. Project keys stay active.'
                  )}
                </p>
              </div>
            ),
            save: async (fields) => {
              const response = await api.post(`/api/teams${base}/keys`, {
                ...fields,
                kind,
                action: edit ? 'update' : 'create',
                ids: edit ? [edit.id] : [],
              })
              return requireServerSuccess(response.data)
            },
          }}
        />
      )}
      <ConfirmDialog
        open={!!del}
        onOpenChange={(v) => {
          if (!v) setDel(null)
        }}
        title={t('Delete API key')}
        desc={del?.name ?? ''}
        destructive
        handleConfirm={() => {
          if (del) {
            action.mutate(
              {
                path: `${base}/keys`,
                data: { action: 'delete', ids: [del.id] },
              },
              {
                onSuccess: () => {
                  setDel(null)
                  setSecret(null)
                },
              }
            )
          }
        }}
      />
    </div>
  )
}
