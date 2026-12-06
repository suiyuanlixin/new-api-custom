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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import { StaticDataTable } from '@/components/data-table'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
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
  const manager = role !== 'member'
  const owner = role === 'owner'
  const root = `/${team.id}`
  const query = useTeamData<{ members: Member[]; requests: Invitation[] }>(
    `${root}/view/members`
  )
  const action = useTeamAction()
  const nav = useNavigate()
  const [username, setUsername] = useState('')
  const [link, setLink] = useState('')
  const [remove, setRemove] = useState<Member | null>(null)
  const [target, setTarget] = useState(0)
  const goBack = () => void nav({ to: '/workspaces', replace: true })
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />
  if (!query.data) return <LoadingState />
  const { members, requests } = query.data
  if (settings) {
    return (
      <div className='grid max-w-3xl gap-4'>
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
        {(owner || team.next_owner_id === uid) && (
          <Card>
            <CardHeader>
              <CardTitle>{t('Team ownership')}</CardTitle>
            </CardHeader>
            <CardContent className='flex flex-wrap items-center gap-3'>
              {owner ? (
                <>
                  <NativeSelect
                    aria-label={t('New owner')}
                    value={target}
                    onChange={(e) => setTarget(Number(e.target.value))}
                  >
                    <NativeSelectOption value={0}>
                      {t('Select member')}
                    </NativeSelectOption>
                    {members
                      .filter((m) => m.user_id !== uid)
                      .map((m) => (
                        <NativeSelectOption key={m.user_id} value={m.user_id}>
                          {m.username}
                        </NativeSelectOption>
                      ))}
                  </NativeSelect>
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
  return (
    <div className='grid gap-4'>
      {manager && (
        <Card>
          <CardHeader>
            <CardTitle>{t('Invite members')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3'>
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
          </CardContent>
        </Card>
      )}
      <StaticDataTable
        data={members}
        getRowKey={(m) => m.user_id}
        columns={[
          { id: 'name', header: t('Username'), cell: (m) => m.username },
          {
            id: 'role',
            header: t('Role'),
            cell: (m) =>
              ({
                owner: t('Owner'),
                admin: t('Administrator'),
                member: t('Member'),
              })[m.role],
          },
          {
            id: 'actions',
            header: t('Actions'),
            cell: (m) => (
              <div className='flex flex-wrap gap-2'>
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
            ),
          },
        ]}
      />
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
      <ConfirmDialog
        open={!!remove}
        onOpenChange={(open) => {
          if (!open) setRemove(null)
        }}
        title={t('Remove member')}
        desc={t(
          'When a member leaves, their member keys stop working. Project keys stay active.'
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
    </div>
  )
}
