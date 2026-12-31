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
import {
  ArrowDown,
  ArrowUp,
  Pencil,
  Plus,
  Power,
  Trash2,
  Users,
} from 'lucide-react'
import { useCallback, useId, useState, useSyncExternalStore } from 'react'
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
import {
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  Field,
  FieldLabel,
  FieldTitle,
  FieldDescription,
  FieldGroup,
  FieldSeparator,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TitledCard } from '@/components/ui/titled-card'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { LanguagePreferencesCard } from '@/features/profile/components/language-preferences-card'
import { useEditorPage } from '@/hooks/use-editor-page'
import { formatTimestamp, formatQuota } from '@/lib/format'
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
import { MemberEditor } from './member-editor'
import { TeamSettingsForm } from './settings-form'

type Operation = {
  team_id: number
  action: string
  generation?: string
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
function useTeamOperation(onError?: () => void) {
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
        onError,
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
          confirmText={command?.label}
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
function canEditTeamMember(
  info: TeamOverview,
  member: Member,
  actorId?: number
) {
  return (
    info.can_manage_members &&
    (info.role === 'owner' ||
      (member.role === 'member' && member.user_id !== actorId))
  )
}

// The server supplies absolute expiry times. Resubscribe when a link or
// transfer is replaced, including when the previous one has already expired.
function useBeforeDeadline(seconds: number) {
  const deadline = seconds * 1000
  const subscribe = useCallback(
    (notify: () => void) => {
      const remaining = deadline - Date.now()
      if (!(remaining > 0)) return () => {}
      const timer = window.setTimeout(notify, remaining)
      return () => window.clearTimeout(timer)
    },
    [deadline]
  )
  return useSyncExternalStore(subscribe, () => deadline > Date.now())
}

function MemberEditorPage({
  current,
  teamId,
  owner,
  refresh,
  close,
}: {
  current?: Member
  teamId: number
  owner: boolean
  refresh: () => void
  close: (options?: { ignoreBlocker?: boolean }) => void
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(current)
  if (!editing) {
    return (
      <Dialog
        page
        open
        onOpenChange={(open) => !open && close()}
        title={t('Edit member')}
      >
        <ErrorState title={t('Not found')} />
      </Dialog>
    )
  }
  const sameMembership = current && current.generation === editing.generation
  return (
    <MemberEditor
      key={editing.revision}
      teamId={teamId}
      owner={owner}
      member={editing}
      stale={!sameMembership || current.revision !== editing.revision}
      reload={() => (sameMembership ? setEditing(current) : close())}
      onClose={close}
      onSaved={() => close({ ignoreBlocker: true })}
      refresh={refresh}
    />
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
  const { editor, openEditor, closeEditor } = useEditorPage('member')
  const [username, setUsername] = useState('')
  const inviteFormId = useId()
  const [revoking, setRevoking] = useState(false)
  const memberOperation = useTeamOperation(() => void query.refetch())
  const [leaving, setLeaving] = useState(false)
  const [targetRef, setTargetRef] = useState('')
  const transferUntil = settings && team.next_owner_id ? team.transfer_until : 0
  const pendingTransfer = useBeforeDeadline(transferUntil)
  const activeInvite = useBeforeDeadline(team.link_expiry)
  const goBack = () => void nav({ to: '/workspaces', replace: true })
  if (manager && (!settings || owner) && query.isError) {
    return <ErrorState onRetry={() => void query.refetch()} />
  }
  if (manager && (!settings || owner) && !query.data) return <LoadingState />
  const { members, requests } = query.data ?? { members: [], requests: [] }
  const currentEditorRow =
    typeof editor === 'number'
      ? members.find(
          (m) => m.user_id === editor && canEditTeamMember(info, m, uid)
        )
      : undefined
  if (settings) {
    const eligible = members.filter((m) => m.user_id !== uid && !m.disabled)
    const target = eligible.find(
      (m) => `${m.user_id}:${m.generation}` === targetRef
    )
    const transferHint = t(
      'The selected member must accept within 24 hours. The previous owner’s API keys will stop working after the transfer.'
    )
    return (
      <div className='grid w-full min-w-0 gap-3 md:gap-4'>
        {owner ? (
          <Card data-card-hover='false'>
            <CardContent>
              <TeamSettingsForm
                team={team}
                onSaved={() => toast.success(t('Saved'))}
              />
            </CardContent>
          </Card>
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
            onClick={() => setLeaving(true)}
          >
            {t('Leave team')}
          </Button>
        )}
        <ConfirmDialog
          open={leaving}
          onOpenChange={setLeaving}
          title={t('Leave team')}
          desc={t('You will lose access to this team and its API keys.')}
          confirmText={t('Leave team')}
          destructive
          isLoading={action.isPending}
          handleConfirm={() => {
            if (uid) {
              action.mutate(
                {
                  path: `${root}/members/${uid}`,
                  method: 'patch',
                  data: {
                    role: 'remove',
                    generation: info.membership_generation,
                  },
                },
                { onSuccess: goBack }
              )
            }
          }}
        />
        <LanguagePreferencesCard profile={null} />
        {(owner || (pendingTransfer && team.next_owner_id === uid)) && (
          <TitledCard
            title={t('Team ownership')}
            icon={<Users />}
            disableHoverEffect
          >
            <FieldGroup>
              {owner ? (
                <>
                  <Field aria-label={t('Transfer ownership')}>
                    <FieldTitle>{t('Transfer ownership')}</FieldTitle>
                    <FieldDescription>{transferHint}</FieldDescription>
                    <div className='flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center'>
                      <Select
                        value={target ? targetRef : ''}
                        onValueChange={(value) => setTargetRef(value ?? '')}
                        items={[
                          { value: '', label: t('Select member') },
                          ...eligible.map((m) => ({
                            value: `${m.user_id}:${m.generation}`,
                            label: m.username,
                          })),
                        ]}
                      >
                        <SelectTrigger
                          aria-label={t('New owner')}
                          className='w-full min-w-0 sm:w-56'
                        >
                          <SelectValue className='min-w-0 truncate' />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value=''>{t('Select member')}</SelectItem>
                          {eligible.map((m) => (
                            <SelectItem
                              key={m.user_id}
                              value={`${m.user_id}:${m.generation}`}
                            >
                              {m.username}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <TeamOperation
                        label={t('Transfer ownership')}
                        description={[target?.username, transferHint]
                          .filter(Boolean)
                          .join(': ')}
                        operation={{
                          team_id: team.id,
                          action: 'transfer',
                          target_id: target?.user_id,
                          generation: target?.generation,
                        }}
                        disabled={!target}
                      />
                      {pendingTransfer && (
                        <TeamOperation
                          label={t('Cancel transfer')}
                          description={team.name}
                          operation={{ team_id: team.id, action: 'cancel' }}
                        />
                      )}
                    </div>
                  </Field>
                  <FieldSeparator />
                  <DissolveTeamSection team={team} onDone={goBack} />
                </>
              ) : (
                <div className='flex flex-col sm:items-start'>
                  <TeamOperation
                    label={t('Accept ownership')}
                    description={team.name}
                    operation={{
                      team_id: team.id,
                      target_id: uid,
                      generation: info.membership_generation,
                      action: 'accept',
                    }}
                  />
                </div>
              )}
            </FieldGroup>
          </TitledCard>
        )}
      </div>
    )
  }
  if (!manager) return <ErrorState title={t('Team access denied')} />
  return (
    <SectionPageLayout stackActionsOnMobile>
      <SectionPageLayout.Title>{t('Team members')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button size='sm' onClick={() => setInviting(true)}>
          <Plus aria-hidden='true' />
          {t('Invite members')}
        </Button>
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
        {activeInvite && (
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
              if (!canEditTeamMember(info, m, uid)) {
                return '—'
              }
              const run = (
                verb: 'enable' | 'disable' | 'promote' | 'demote' | 'remove',
                label: string,
                hint?: string
              ) => {
                const changes = {
                  promote: { role: 'admin' },
                  demote: { role: 'member' },
                  remove: { role: 'remove' },
                  enable: { action: 'enable' },
                  disable: { action: 'disable' },
                } as const
                memberOperation.begin({
                  label,
                  description: hint ? `${m.username}: ${hint}` : m.username,
                  destructive: verb === 'disable' || verb === 'remove',
                  operation: {
                    team_id: team.id,
                    target_id: m.user_id,
                    action: verb,
                    generation: m.generation,
                  },
                  request: {
                    path: `${root}/members/${m.user_id}`,
                    method: 'patch',
                    data: { ...changes[verb], generation: m.generation },
                  },
                })
              }
              return (
                <div className='-ml-1.5 flex items-center gap-1'>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          variant='ghost'
                          size='icon-sm'
                          aria-label={t('Edit {{name}}', { name: m.username })}
                          onClick={() => openEditor(m.user_id)}
                          disabled={memberOperation.busy}
                        />
                      }
                    >
                      <Pencil />
                    </TooltipTrigger>
                    <TooltipContent>{t('Edit')}</TooltipContent>
                  </Tooltip>
                  {m.role !== 'owner' && (
                    <DataTableRowActionMenu
                      ariaLabel={t('Actions for {{name}}', {
                        name: m.username,
                      })}
                      contentClassName='w-48'
                    >
                      <DropdownMenuItem
                        disabled={memberOperation.busy}
                        onClick={() =>
                          m.disabled
                            ? run('enable', t('Enable'))
                            : run(
                                'disable',
                                t('Disable'),
                                t(
                                  'Team access and existing keys will be paused until re-enabled.'
                                )
                              )
                        }
                      >
                        {m.disabled ? t('Enable') : t('Disable')}
                        <DropdownMenuShortcut>
                          <Power size={16} />
                        </DropdownMenuShortcut>
                      </DropdownMenuItem>
                      {owner && (
                        <DropdownMenuItem
                          disabled={memberOperation.busy}
                          onClick={() =>
                            m.role === 'member'
                              ? run('promote', t('Promote'))
                              : run('demote', t('Demote'))
                          }
                        >
                          {m.role === 'member' ? t('Promote') : t('Demote')}
                          <DropdownMenuShortcut>
                            {m.role === 'member' ? (
                              <ArrowUp size={16} />
                            ) : (
                              <ArrowDown size={16} />
                            )}
                          </DropdownMenuShortcut>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant='destructive'
                        disabled={memberOperation.busy}
                        onClick={() =>
                          run(
                            'remove',
                            t('Remove member'),
                            t(
                              'This member will lose access to this team and its API keys.'
                            )
                          )
                        }
                      >
                        {t('Remove member')}
                        <DropdownMenuShortcut>
                          <Trash2 size={16} />
                        </DropdownMenuShortcut>
                      </DropdownMenuItem>
                    </DataTableRowActionMenu>
                  )}
                </div>
              )
            }}
          />
          {typeof editor === 'number' && (
            <MemberEditorPage
              key={editor}
              teamId={team.id}
              owner={owner}
              current={currentEditorRow}
              close={closeEditor}
              refresh={() => void query.refetch()}
            />
          )}
          {manager && requests.length > 0 && (
            <StaticDataTable
              className='rounded-panel p-2.5 md:p-3'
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
      accessorFn: (m) => [m.username, m.nickname].filter(Boolean).join(' '),
      id: 'username',
      header: t('Username'),
      cell: ({ row }) => (
        <div className='grid min-w-0 gap-0.5'>
          <LongText className='max-w-[160px] text-sm font-normal'>
            {row.original.nickname || row.original.username}
          </LongText>
          {row.original.nickname && (
            <LongText className='text-muted-foreground max-w-[160px] text-xs'>
              {row.original.username}
            </LongText>
          )}
        </div>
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
      accessorKey: 'disabled',
      header: t('Status'),
      cell: ({ row }) => (
        <StatusBadge
          label={row.original.disabled ? t('Disabled') : t('Enabled')}
          variant={row.original.disabled ? 'danger' : 'success'}
          copyable={false}
        />
      ),
    },
    {
      accessorKey: 'available_quota',
      header: t('Available allowance'),
      cell: ({ row }) =>
        row.original.role === 'owner'
          ? t('Unlimited')
          : formatQuota(row.original.available_quota, t),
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
