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
import type { ColumnDef, ColumnFiltersState } from '@tanstack/react-table'
import { Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import {
  useDataTable,
  DataTablePage,
  StaticDataTable,
  DataTableRowActionMenu,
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
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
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
import { DissolveTeamSection } from './dissolve-team-section'
import { TeamSettingsForm } from './settings-form'

type Operation = {
  team_id: number
  action: string
  target_id?: number
  amount?: number
  reference?: string
  group?: string
}
type TeamCommand = {
  label: string
  description: string
  operation: Operation
  request?: TeamAction
  destructive?: boolean
  onDone?: () => void
}

// The command and its verification belong to the page, not to a recyclable table row.
function useTeamOperation() {
  const { t } = useTranslation()
  const [command, begin] = useState<TeamCommand | null>(null)
  const verification = useSecureVerification()
  const mutation = useTeamAction()
  async function confirm() {
    if (!command) return
    begin(null)
    const { label, description, operation, request, onDone } = command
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
  return {
    begin,
    busy: !!command || mutation.isPending || verification.isActive,
    dialogs: (
      <>
        <ConfirmDialog
          open={!!command}
          onOpenChange={(open) => {
            if (!open) begin(null)
          }}
          title={command?.label ?? ''}
          desc={command?.description ?? ''}
          destructive={command?.destructive}
          handleConfirm={() => void confirm()}
        />
        <SecureVerificationDialog {...verification.dialogProps} />
      </>
    ),
  }
}

export function TeamOperation({
  disabled = false,
  ...command
}: TeamCommand & { disabled?: boolean }) {
  const { begin, busy, dialogs } = useTeamOperation()
  return (
    <>
      <Button
        variant={command.destructive ? 'destructive' : 'outline'}
        disabled={disabled || busy}
        onClick={() => begin(command)}
      >
        {command.label}
      </Button>
      {dialogs}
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
  const inviteFormId = useId()
  const [revoking, setRevoking] = useState(false)
  const memberOperation = useTeamOperation()
  const [remove, setRemove] = useState<Member | null>(null)
  const [target, setTarget] = useState(0)
  const goBack = () => void nav({ to: '/workspaces', replace: true })
  if (manager && (!settings || owner) && query.isError) {
    return <ErrorState onRetry={() => void query.refetch()} />
  }
  if (manager && (!settings || owner) && !query.data) return <LoadingState />
  const { members, requests } = query.data ?? { members: [], requests: [] }
  const leaving = !!remove && remove.user_id === uid
  const removeDialog = (
    <ConfirmDialog
      open={!!remove}
      onOpenChange={(open) => {
        if (!open) setRemove(null)
      }}
      title={leaving ? t('Leave team') : t('Remove member')}
      desc={
        leaving
          ? t('You will lose access to this team and its API keys.')
          : t('This member will lose access to this team and its API keys.')
      }
      confirmText={leaving ? t('Leave team') : t('Remove member')}
      destructive
      isLoading={action.isPending}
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
      <div className='grid w-full min-w-0 gap-6'>
        {owner ? (
          <TeamSettingsForm
            team={team}
            onSaved={() => toast.success(t('Saved'))}
          />
        ) : (
          <Card data-card-hover='false'>
            <CardHeader>
              <CardTitle>{team.name}</CardTitle>
            </CardHeader>
            <CardContent>{team.description || t('No description')}</CardContent>
          </Card>
        )}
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
                      'The selected member must accept within 24 hours. The previous owner’s API keys will stop working after the transfer.'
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
        {owner && <DissolveTeamSection team={team} onDone={goBack} />}
      </div>
    )
  }
  if (!manager) return <ErrorState title={t('Team access denied')} />
  return (
    <SectionPageLayout stackActionsOnMobile>
      <SectionPageLayout.Title>{t('Team members')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <CopyButton
          size='sm'
          variant='outline'
          aria-label={t('Copy invite link')}
          tooltip={t('Join links expire in 7 days. Requests must be approved.')}
          disabled={action.isPending}
          value={async () => {
            const result = (await action.mutateAsync({
              path: `${root}/invitations`,
              data: { action: 'link' },
            })) as { token: string }
            return `${location.origin}/workspaces#join=${result.token}`
          }}
        >
          {t('Copy invite link')}
        </CopyButton>
        <Button size='sm' onClick={() => setInviting(true)}>
          <Plus />
          {t('Invite members')}
        </Button>
        {team.link_expiry > Date.now() / 1000 && (
          <DataTableRowActionMenu ariaLabel={t('More actions')}>
            <DropdownMenuItem
              disabled={action.isPending}
              onClick={() => setRevoking(true)}
            >
              {t('Revoke link')}
            </DropdownMenuItem>
          </DataTableRowActionMenu>
        )}
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='space-y-4'>
          <Dialog
            open={inviting}
            onOpenChange={(open) => {
              setInviting(open)
              if (!open) setUsername('')
            }}
            title={t('Invite members')}
            contentClassName='sm:max-w-md'
            footer={
              <Button
                form={inviteFormId}
                type='submit'
                disabled={action.isPending || !username.trim()}
              >
                {t('Invite')}
              </Button>
            }
          >
            <form
              id={inviteFormId}
              onSubmit={(e) => {
                e.preventDefault()
                if (!username.trim() || action.isPending) return
                action.mutate(
                  {
                    path: `${root}/invitations`,
                    data: { action: 'invite', username: username.trim() },
                  },
                  {
                    onSuccess: () => {
                      setInviting(false)
                      setUsername('')
                      toast.success(t('Invitation submitted'))
                    },
                  }
                )
              }}
            >
              <Field>
                <FieldLabel htmlFor={`${inviteFormId}-username`}>
                  {t('Username')}
                </FieldLabel>
                <Input
                  id={`${inviteFormId}-username`}
                  placeholder={t('Username')}
                  maxLength={100}
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </Field>
            </form>
          </Dialog>
          <ConfirmDialog
            open={revoking}
            onOpenChange={setRevoking}
            title={t('Revoke link')}
            desc={t(
              'People will no longer be able to request to join with this link.'
            )}
            destructive
            isLoading={action.isPending}
            handleConfirm={() =>
              action.mutate(
                { path: `${root}/invitations`, data: { action: 'revoke' } },
                { onSuccess: () => setRevoking(false) }
              )
            }
          />
          {memberOperation.dialogs}
          <MemberDirectory
            members={members}
            actions={(m) => {
              if (m.role === 'owner') {
                return owner ? (
                  <Button
                    variant='ghost'
                    size='sm'
                    render={
                      <Link
                        to='/teams/$teamId/$section'
                        params={{
                          teamId: String(team.id),
                          section: 'settings',
                        }}
                      />
                    }
                  >
                    {t('Team settings')}
                  </Button>
                ) : (
                  '—'
                )
              }
              if (!owner && m.user_id !== uid && m.role !== 'member') return '—'
              const promote = m.role === 'member'
              return (
                <DataTableRowActionMenu
                  ariaLabel={t('Actions for {{name}}', { name: m.username })}
                >
                  {owner && m.role === 'admin' && (
                    <DropdownMenuItem onClick={() => setPermissions(m)}>
                      {t('Permissions')}
                    </DropdownMenuItem>
                  )}
                  {owner && (
                    <DropdownMenuItem
                      disabled={memberOperation.busy}
                      onClick={() =>
                        memberOperation.begin({
                          label: promote ? t('Promote') : t('Demote'),
                          description: m.username,
                          operation: {
                            team_id: team.id,
                            target_id: m.user_id,
                            action: promote ? 'promote' : 'demote',
                          },
                          request: {
                            path: `${root}/members/${m.user_id}`,
                            method: 'patch',
                            data: { role: promote ? 'admin' : 'member' },
                          },
                        })
                      }
                    >
                      {promote ? t('Promote') : t('Demote')}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    variant='destructive'
                    onClick={() => setRemove(m)}
                  >
                    {m.user_id === uid ? t('Leave team') : t('Remove')}
                  </DropdownMenuItem>
                </DataTableRowActionMenu>
              )
            }}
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
                      <Button
                        variant='outline'
                        size='sm'
                        disabled={memberOperation.busy}
                        onClick={() => {
                          setPermissions(null)
                          memberOperation.begin({
                            label: granted ? t('Disable') : t('Enable'),
                            description: `${permissions.username}: ${label}`,
                            operation: {
                              team_id: team.id,
                              target_id: permissions.user_id,
                              action: (granted ? 'restrict_' : 'grant_') + perm,
                            },
                          })
                        }}
                      >
                        {granted ? t('Disable') : t('Enable')}
                      </Button>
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
        </div>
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
