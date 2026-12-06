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
import { useNavigate } from '@tanstack/react-router'
import type { ColumnDef, ColumnFiltersState } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import {
  useDataTable,
  DataTablePage,
  StaticDataTable,
} from '@/components/data-table'
import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { LongText } from '@/components/long-text'
import { StatusBadge } from '@/components/status-badge'
import { TableId } from '@/components/table-id'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { LanguagePreferencesCard } from '@/features/profile/components/language-preferences-card'
import { formatTimestamp } from '@/lib/format'
import { useAuthStore } from '@/stores/auth-store'

import {
  useTeamData,
  useTeamAction,
  type TeamOverview,
  type Member,
  type Invitation,
  type TeamAction,
} from './api'
import { TeamSettingsForm } from './settings-form'

type Operation = {
  team_id: number
  action: string
  target_id?: number
  amount?: number
  reference?: string
  group?: string
}
// Confirm the destination and amount before obtaining a proof bound to this exact operation.
export function TeamOperation({
  label,
  description,
  operation,
  request,
  destructive = false,
  onDone,
  disabled = false,
}: {
  label: string
  description: string
  operation: Operation
  request?: TeamAction
  destructive?: boolean
  onDone?: () => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const verification = useSecureVerification()
  const mutation = useTeamAction()
  async function confirm() {
    setOpen(false)
    const proof = await verification.requestVerification({
      scope: 'team.operation',
      context: operation,
      title: label,
      description,
    })
    if (!proof) return
    mutation.mutate(
      {
        ...request,
        path: request?.path ?? `/${operation.team_id}/owner-actions`,
        data: request?.data ?? operation,
        proof: proof.proof_token,
      },
      {
        onSuccess: () => {
          toast.success(t('Success'))
          onDone?.()
        },
      }
    )
  }
  return (
    <>
      <Button
        variant={destructive ? 'destructive' : 'outline'}
        disabled={disabled || mutation.isPending || verification.isActive}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={label}
        desc={description}
        destructive={destructive}
        handleConfirm={() => void confirm()}
      />
      <SecureVerificationDialog {...verification.dialogProps} />
    </>
  )
}
export function TeamMembers({
  info,
  settings = false,
}: {
  info: TeamOverview
  settings?: boolean
}) {
  const { t } = useTranslation()
  const { team, role } = info
  const uid = useAuthStore((s) => s.auth.user?.id)
  const manager = info.can_manage_members
  const owner = role === 'owner'
  const root = `/${team.id}`
  const query = useTeamData<{ members: Member[]; requests: Invitation[] }>(
    `${root}/view/members`,
    manager && (!settings || owner)
  )
  const action = useTeamAction()
  const nav = useNavigate()
  const [inviting, setInviting] = useState(false)
  const [permissions, setPermissions] = useState<Member | null>(null)
  const [username, setUsername] = useState('')
  const [link, setLink] = useState('')
  const [remove, setRemove] = useState<Member | null>(null)
  const [target, setTarget] = useState(0)
  const goBack = () => void nav({ to: '/workspaces', replace: true })
  if (manager && (!settings || owner) && query.isError) {
    return <ErrorState onRetry={() => void query.refetch()} />
  }
  if (manager && (!settings || owner) && !query.data) return <LoadingState />
  const { members, requests } = query.data ?? { members: [], requests: [] }
  const removeDialog = (
    <ConfirmDialog
      open={!!remove}
      onOpenChange={(open) => {
        if (!open) setRemove(null)
      }}
      title={t('Remove member')}
      desc={t(
        'After a member leaves, rotate any shared API keys they may have copied.'
      )}
      destructive
      handleConfirm={() => {
        if (!remove) return
        action.mutate(
          {
            path: `${root}/members/${remove.user_id}`,
            method: 'patch',
            data: { role: 'remove' },
          },
          {
            onSuccess: () => {
              if (remove.user_id === uid) goBack()
              setRemove(null)
            },
          }
        )
      }}
    />
  )
  if (settings) {
    return (
      <div className='mx-auto grid w-full max-w-3xl gap-4'>
        <Card>
          <CardHeader>
            <CardTitle>{team.name}</CardTitle>
          </CardHeader>
          <CardContent>
            {owner ? (
              <TeamSettingsForm
                team={team}
                onSaved={() => toast.success(t('Saved'))}
              />
            ) : (
              <p>{team.description || t('No description')}</p>
            )}
          </CardContent>
        </Card>
        {!owner && uid && (
          <Button
            variant='outline'
            className='justify-self-start'
            onClick={() =>
              setRemove({
                user_id: uid,
                username: '',
                role,
                admin_restrictions: 0,
              })
            }
          >
            {t('Leave team')}
          </Button>
        )}
        {removeDialog}
        <LanguagePreferencesCard profile={null} />
        {(owner || team.next_owner_id === uid) && (
          <Card>
            <CardHeader>
              <CardTitle>{t('Team ownership')}</CardTitle>
            </CardHeader>
            <CardContent className='flex flex-wrap items-center gap-3'>
              {owner ? (
                <>
                  <Select
                    value={String(target)}
                    onValueChange={(value) => setTarget(Number(value))}
                    items={[
                      { value: '0', label: t('Select member') },
                      ...members
                        .filter((m) => m.user_id !== uid)
                        .map((m) => ({
                          value: String(m.user_id),
                          label: m.username,
                        })),
                    ]}
                  >
                    <SelectTrigger aria-label={t('New owner')}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='0'>{t('Select member')}</SelectItem>
                      {members
                        .filter((m) => m.user_id !== uid)
                        .map((m) => (
                          <SelectItem key={m.user_id} value={String(m.user_id)}>
                            {m.username}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <TeamOperation
                    label={t('Transfer ownership')}
                    description={t(
                      'The selected member must accept within 24 hours.'
                    )}
                    operation={{
                      team_id: team.id,
                      action: 'transfer',
                      target_id: target,
                    }}
                    disabled={!target}
                  />
                  {team.next_owner_id !== 0 && (
                    <TeamOperation
                      label={t('Cancel transfer')}
                      description={team.name}
                      operation={{ team_id: team.id, action: 'cancel' }}
                    />
                  )}
                  <TeamOperation
                    destructive
                    label={t('Dissolve team')}
                    description={t(
                      'The balance must be zero and all payments and requests must be finished.'
                    )}
                    operation={{ team_id: team.id, action: 'dissolve' }}
                    onDone={goBack}
                  />
                </>
              ) : (
                <TeamOperation
                  label={t('Accept ownership')}
                  description={team.name}
                  operation={{
                    team_id: team.id,
                    target_id: uid,
                    action: 'accept',
                  }}
                />
              )}
            </CardContent>
          </Card>
        )}
      </div>
    )
  }
  if (!manager) return <ErrorState title={t('Team access denied')} />
  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>{t('Team members')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button size='sm' onClick={() => setInviting(true)}>
          <Plus />
          {t('Invite members')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <Dialog
          open={inviting}
          onOpenChange={setInviting}
          title={t('Invite members')}
        >
          <div className='grid gap-4'>
            <form
              className='flex flex-wrap gap-2'
              onSubmit={(e) => {
                e.preventDefault()
                action.mutate(
                  {
                    path: `${root}/invitations`,
                    data: { action: 'invite', username: username.trim() },
                  },
                  {
                    onSuccess: () => {
                      setUsername('')
                      toast.success(t('Invitation submitted'))
                    },
                  }
                )
              }}
            >
              <Input
                className='max-w-xs'
                aria-label={t('Username')}
                placeholder={t('Username')}
                maxLength={100}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <Button type='submit' disabled={action.isPending}>
                {t('Invite')}
              </Button>
            </form>
            <p className='text-muted-foreground text-sm'>
              {t('Join links expire in 7 days. Requests must be approved.')}
            </p>
            <div className='flex flex-wrap gap-2'>
              <Button
                variant='outline'
                disabled={action.isPending}
                onClick={() =>
                  action.mutate(
                    { path: `${root}/invitations`, data: { action: 'link' } },
                    {
                      onSuccess: (r) =>
                        setLink(
                          `${location.origin}/workspaces#join=${(r as { token: string }).token}`
                        ),
                    }
                  )
                }
              >
                {t('Generate invite link')}
              </Button>
              {team.link_expiry > Date.now() / 1000 && (
                <Button
                  variant='outline'
                  disabled={action.isPending}
                  onClick={() =>
                    action.mutate(
                      {
                        path: `${root}/invitations`,
                        data: { action: 'revoke' },
                      },
                      { onSuccess: () => setLink('') }
                    )
                  }
                >
                  {t('Revoke link')}
                </Button>
              )}
              {link && (
                <CopyButton value={link} size='default'>
                  {t('Copy link')}
                </CopyButton>
              )}
            </div>
          </div>
        </Dialog>
        <MemberDirectory
          members={members}
          actions={(m) => (
            <div className='flex flex-wrap gap-2'>
              {owner && m.role === 'admin' && (
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => setPermissions(m)}
                >
                  {t('Permissions')}
                </Button>
              )}
              {owner && m.role !== 'owner' && (
                <TeamOperation
                  label={m.role === 'admin' ? t('Demote') : t('Promote')}
                  description={m.username}
                  operation={{
                    team_id: team.id,
                    action: m.role === 'admin' ? 'demote' : 'promote',
                    target_id: m.user_id,
                  }}
                  request={{
                    path: `${root}/members/${m.user_id}`,
                    method: 'patch',
                    data: { role: m.role === 'admin' ? 'member' : 'admin' },
                  }}
                />
              )}{' '}
              {m.role !== 'owner' &&
                (m.user_id === uid ||
                  owner ||
                  (manager && m.role === 'member')) && (
                  <Button variant='outline' onClick={() => setRemove(m)}>
                    {m.user_id === uid ? t('Leave team') : t('Remove')}
                  </Button>
                )}
            </div>
          )}
        />
        <Dialog
          open={!!permissions}
          onOpenChange={(open) => {
            if (!open) setPermissions(null)
          }}
          title={t('Permissions')}
        >
          {permissions && (
            <div className='grid gap-3'>
              {(
                [
                  [1, 'members', t('Manage members')],
                  [2, 'logs', t('View all usage logs')],
                ] as const
              ).map(([bit, perm, label]) => {
                const granted = !(permissions.admin_restrictions & bit)
                return (
                  <div
                    key={perm}
                    className='flex items-center justify-between gap-4'
                  >
                    <span>{label}</span>
                    <TeamOperation
                      label={granted ? t('Disable') : t('Enable')}
                      description={`${permissions.username}: ${label}`}
                      operation={{
                        team_id: team.id,
                        target_id: permissions.user_id,
                        action: (granted ? 'restrict_' : 'grant_') + perm,
                      }}
                      onDone={() => setPermissions(null)}
                    />
                  </div>
                )
              })}
            </div>
          )}
        </Dialog>
        {manager && requests.length > 0 && (
          <StaticDataTable
            data={requests}
            getRowKey={(r) => r.id}
            columns={[
              { id: 'name', header: t('Username'), cell: (r) => r.username },
              {
                id: 'expires',
                header: t('Expires at'),
                cell: (r) => formatTimestamp(r.expires_at),
              },
              {
                id: 'action',
                header: t('Actions'),
                cell: (r) =>
                  r.kind === 'invite' ? (
                    t('Invitation pending')
                  ) : (
                    <div className='flex gap-2'>
                      {[true, false].map((accept) => (
                        <Button
                          variant='outline'
                          key={String(accept)}
                          disabled={action.isPending}
                          onClick={() =>
                            action.mutate({
                              path: `${root}/requests/${r.id}`,
                              data: { accept },
                            })
                          }
                        >
                          {accept ? t('Approve') : t('Decline')}
                        </Button>
                      ))}
                    </div>
                  ),
              },
            ]}
          />
        )}
        {removeDialog}
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}

function MemberDirectory({
  members,
  actions,
}: {
  members: Member[]
  actions: (m: Member) => React.ReactNode
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const roleLabels = {
    owner: t('Owner'),
    admin: t('Administrator'),
    member: t('Member'),
  }
  const columns: ColumnDef<Member>[] = [
    {
      accessorKey: 'user_id',
      header: t('ID'),
      cell: ({ row }) => (
        <TableId value={row.original.user_id} className='w-[60px] text-sm' />
      ),
      size: 80,
    },
    {
      accessorKey: 'username',
      header: t('Username'),
      cell: ({ row }) => (
        <LongText className='max-w-[140px] text-sm font-normal'>
          {row.original.username}
        </LongText>
      ),
      meta: { mobileTitle: true },
    },
    {
      accessorKey: 'role',
      header: t('Role'),
      cell: ({ row }) => (
        <StatusBadge
          label={roleLabels[row.original.role]}
          variant={row.original.role === 'member' ? 'neutral' : 'info'}
          copyable={false}
        />
      ),
    },
    {
      id: 'actions',
      header: t('Actions'),
      cell: ({ row }) => actions(row.original),
    },
  ]
  const { table } = useDataTable({
    data: members,
    columns,
    getRowId: (m) => String(m.user_id),
    columnFilters,
    onColumnFiltersChange: setColumnFilters,
    globalFilter: search,
    onGlobalFilterChange: setSearch,
    manualPagination: false,
    manualFiltering: false,
    withFilteredRowModel: true,
    withPaginationRowModel: true,
    enableRowSelection: false,
  })
  return (
    <DataTablePage
      table={table}
      columns={columns}
      emptyTitle={t('No Users Found')}
      toolbarProps={{ searchPlaceholder: t('Filter by username') }}
    />
  )
}
