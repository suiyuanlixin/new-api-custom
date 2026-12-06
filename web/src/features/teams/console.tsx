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
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Tickets } from '@/features/tickets'
import { downloadCsv, toCsvLine } from '@/features/usage-logs/lib/export'
import { BillingHistoryDialog } from '@/features/wallet/components/dialogs/billing-history-dialog'
import { RechargePanel } from '@/features/wallet/recharge-panel'
import { getCurrencyLabel } from '@/lib/currency'
import {
  formatNumber,
  formatQuota,
  formatTimestamp,
  parseQuotaFromDollars,
} from '@/lib/format'

import {
  useTeamData,
  type TeamOverview,
  type Entry,
  type Usage,
  type Audit,
} from './api'
import { TeamKeys } from './keys'
import { TeamMembers, TeamOperation } from './members'
import { TeamPlayground } from './playground'

function TeamWallet({ info }: { info: TeamOverview }) {
  const { t } = useTranslation()
  const { team, role } = info
  const query = useTeamData<Entry[]>(`/${team.id}/view/wallet`)
  const [showHistory, setShowHistory] = useState(false)
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState(() => crypto.randomUUID())
  const units = parseQuotaFromDollars(Number(amount))
  const done = () => {
    setAmount('')
    setReference(crypto.randomUUID())
  }
  return (
    <div className='grid gap-4'>
      <Card>
        <CardHeader>
          <CardTitle>
            {t('Team balance')} · {formatQuota(team.balance, t)}
          </CardTitle>
        </CardHeader>
        <CardContent className='grid gap-3'>
          <p>
            {t('Available balance')}:{' '}
            {formatQuota(team.balance - team.reserved, t)}
          </p>
          {role === 'owner' && (
            <>
              <label>
                {t('Amount')} ({getCurrencyLabel(t)})
                <Input
                  className='max-w-xs'
                  type='number'
                  step='any'
                  min='0'
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value)
                    setReference(crypto.randomUUID())
                  }}
                />
              </label>
              <div className='flex flex-wrap gap-2'>
                {(['deposit', 'withdraw'] as const).map((action) => {
                  const label =
                    action === 'deposit'
                      ? t('From personal wallet')
                      : t('To personal wallet')
                  return (
                    <TeamOperation
                      key={action}
                      label={label}
                      description={`${label} · ${team.name} · ${formatQuota(units, t)}`}
                      operation={{
                        team_id: team.id,
                        action,
                        amount: units,
                        reference,
                      }}
                      disabled={
                        !Number.isSafeInteger(units) ||
                        units <= 0 ||
                        (action === 'withdraw' &&
                          units > team.balance - team.reserved)
                      }
                      onDone={done}
                    />
                  )
                })}
              </div>
            </>
          )}
        </CardContent>
      </Card>
      {role === 'owner' && (
        <>
          <RechargePanel
            teamId={team.id}
            onRefresh={() => query.refetch()}
            onOpenBilling={() => setShowHistory(true)}
          />
          {showHistory && (
            <BillingHistoryDialog
              teamId={team.id}
              open
              onOpenChange={setShowHistory}
            />
          )}
        </>
      )}
      {query.isError && <ErrorState onRetry={() => void query.refetch()} />}
      {query.isPending && <LoadingState />}
      {!query.isError && query.data && (
        <StaticDataTable
          data={query.data}
          emptyContent={t('No data')}
          getRowKey={(e) => e.id}
          columns={[
            {
              id: 'time',
              header: t('Time'),
              cell: (e) => formatTimestamp(e.created_at),
            },
            {
              id: 'type',
              header: t('Type'),
              cell: (e) => t(eventLabels[e.kind] ?? e.kind),
            },
            {
              id: 'amount',
              header: t('Amount'),
              cell: (e) => formatQuota(e.amount, t),
            },
          ]}
        />
      )}
    </div>
  )
}
const eventLabels: Record<string, string> = {
  deposit: 'From personal wallet',
  withdraw: 'To personal wallet',
  redemption: 'Redemption',
  topup: 'Top-up',
  created: 'Create team',
  settings: 'Team settings',
  apply: 'Request to join',
  invite: 'Invite',
  declined: 'Declined',
  accepted: 'Accepted',
  remove: 'Remove member',
  admin: 'Administrator',
  member: 'Member',
  transfer: 'Transfer ownership',
  accept: 'Accept ownership',
  cancel: 'Cancel transfer',
  dissolve: 'Dissolve team',
  key_created: 'Create API key',
  key_updated: 'Update API Key',
  key_enable: 'Enable',
  key_disable: 'Disable',
  key_delete: 'Delete API key',
  key_read: 'Reveal',
  link_created: 'Generate invite link',
  link_revoked: 'Revoke link',
  pricing: 'Pricing group',
  settled: 'Settled',
  reserved: 'Reserved',
  refunded: 'Refunded',
}
function TeamRecords({ id, section }: { id: number; section: string }) {
  const { t } = useTranslation()
  const analytics = section === 'analytics'
  const audit = section === 'audit'
  const base = `/${id}/view/`
  const stats = useTeamData<
    (Pick<
      Usage,
      'model_name' | 'charge' | 'prompt_tokens' | 'completion_tokens'
    > & { calls: number })[]
  >(`${base}analytics`, analytics)
  const events = useTeamData<Audit[]>(`${base}audit`, audit)
  const usage = useTeamData<Usage[]>(
    base + (section === 'tasks' ? 'tasks' : 'logs'),
    !analytics && !audit
  )
  let query: {
    isError: boolean
    isPending: boolean
    refetch: () => Promise<unknown>
  } = usage
  if (analytics) query = stats
  else if (audit) query = events
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />
  if (query.isPending) return <LoadingState />
  if (analytics) {
    return (
      <StaticDataTable
        data={stats.data ?? []}
        emptyContent={t('No data')}
        getRowKey={(r) => r.model_name}
        columns={[
          { id: 'model', header: t('Model'), cell: (r) => r.model_name },
          {
            id: 'input',
            header: t('Input tokens'),
            cell: (r) =>
              r.prompt_tokens == null ? '—' : formatNumber(r.prompt_tokens),
          },
          {
            id: 'output',
            header: t('Output tokens'),
            cell: (r) =>
              r.completion_tokens == null
                ? '—'
                : formatNumber(r.completion_tokens),
          },
          {
            id: 'calls',
            header: t('Requests'),
            cell: (r) => formatNumber(r.calls),
          },
          {
            id: 'charge',
            header: t('Usage'),
            cell: (r) => formatQuota(r.charge, t),
          },
        ]}
      />
    )
  }
  if (audit) {
    return (
      <StaticDataTable
        data={events.data ?? []}
        emptyContent={t('No data')}
        getRowKey={(r) => r.id}
        columns={[
          {
            id: 'time',
            header: t('Time'),
            cell: (r) => formatTimestamp(r.created_at),
          },
          { id: 'actor', header: t('User ID'), cell: (r) => r.actor_id },
          {
            id: 'action',
            header: t('Action'),
            cell: (r) => t(eventLabels[r.action] ?? r.action),
          },
          {
            id: 'target',
            header: t('Target'),
            cell: (r) => r.target_id || '—',
          },
        ]}
      />
    )
  }
  return (
    <div className='space-y-3'>
      <Button
        variant='outline'
        onClick={() =>
          downloadCsv(`team-${id}-${section}.csv`, [
            toCsvLine([t('Request ID'), t('Model'), t('Status'), t('Usage')]),
            ...(usage.data ?? []).map((r) =>
              toCsvLine([
                r.request_id,
                r.model_name,
                t(eventLabels[r.state] ?? r.state),
                String(r.charge),
              ])
            ),
          ])
        }
      >
        {t('Export')}
      </Button>
      <StaticDataTable
        data={usage.data ?? []}
        emptyContent={t('No data')}
        getRowKey={(r) => r.id}
        columns={[
          {
            id: 'time',
            header: t('Time'),
            cell: (r) => formatTimestamp(r.created_at),
          },
          { id: 'req', header: t('Request ID'), cell: (r) => r.request_id },
          { id: 'model', header: t('Model'), cell: (r) => r.model_name },
          {
            id: 'input',
            header: t('Input tokens'),
            cell: (r) =>
              r.prompt_tokens == null ? '—' : formatNumber(r.prompt_tokens),
          },
          {
            id: 'output',
            header: t('Output tokens'),
            cell: (r) =>
              r.completion_tokens == null
                ? '—'
                : formatNumber(r.completion_tokens),
          },
          {
            id: 'state',
            header: t('Status'),
            cell: (r) => t(eventLabels[r.state] ?? r.state),
          },
          {
            id: 'charge',
            header: t('Usage'),
            cell: (r) => formatQuota(r.charge, t),
          },
        ]}
      />
    </div>
  )
}
export function TeamConsole({
  id,
  section,
  ticket,
}: {
  id: number
  section: string
  ticket?: number
}) {
  const { t } = useTranslation()
  const valid = Number.isSafeInteger(id) && id > 0
  const query = useTeamData<TeamOverview>(`/${id}/view/overview`, valid)
  if (!valid || query.isError) {
    return (
      <ErrorState
        title={t('Team access denied')}
        action={
          <Button render={<Link to='/workspaces' />}>{t('Workspaces')}</Button>
        }
      />
    )
  }
  if (!query.data) return <LoadingState />
  const info = query.data
  const { team } = info
  if (section === 'tickets') return <Tickets scope={id} id={ticket} />
  const titles: Record<string, string> = {
    overview: t('Overview'),
    analytics: t('Dashboard'),
    logs: t('Usage Logs'),
    tasks: t('Task Logs'),
    audit: t('Audit Logs'),
    keys: t('API Keys'),
    members: t('Team members'),
    wallet: t('Wallet'),
    settings: t('Team settings'),
    playground: t('Playground'),
  }
  const sections: Record<string, React.ReactNode> = {
    overview: (
      <div className='grid gap-4'>
        <p className='text-muted-foreground'>{team.description}</p>
        <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
          {[
            [t('Team balance'), formatQuota(team.balance, t)],
            [t('Usage today'), formatQuota(info.day_spent, t)],
            [t('Usage this month'), formatQuota(info.month_spent, t)],
            [t('Pricing group'), team.pricing_group],
          ].map(([label, value]) => (
            <Card key={label}>
              <CardHeader>
                <CardTitle>{label}</CardTitle>
              </CardHeader>
              <CardContent className='text-xl font-semibold'>
                {value}
              </CardContent>
            </Card>
          ))}
        </div>
        <p className='text-muted-foreground text-sm'>
          {t('Daily limit')}:{' '}
          {team.daily_limit === null
            ? t('Unlimited')
            : formatQuota(team.daily_limit, t)}{' '}
          · {t('Monthly limit')}:{' '}
          {team.monthly_limit === null
            ? t('Unlimited')
            : formatQuota(team.monthly_limit, t)}{' '}
          ({team.timezone})
        </p>
        <TeamRecords id={id} section='analytics' />
      </div>
    ),
    members: <TeamMembers info={info} />,
    settings: <TeamMembers info={info} settings />,
    keys: <TeamKeys key={id} info={info} />,
    wallet: <TeamWallet info={info} />,
    playground: <TeamPlayground info={info} />,
    analytics: <TeamRecords id={id} section={section} />,
    audit: <TeamRecords id={id} section={section} />,
    logs: <TeamRecords id={id} section={section} />,
    tasks: <TeamRecords id={id} section={section} />,
  }
  return (
    <SectionPageLayout stackActionsOnMobile>
      <SectionPageLayout.Title>
        {team.name} · {titles[section] ?? t('Not found')}
      </SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button variant='outline' render={<Link to='/workspaces' />}>
          {t('Switch workspace')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        {sections[section] ?? <EmptyState title={t('Not found')} />}
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
