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
import { Link, useSearch } from '@tanstack/react-router'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { StaticDataTable } from '@/components/data-table'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Dashboard } from '@/features/dashboard'
import { ApiKeys } from '@/features/keys'
import { SettingsPageFrame } from '@/features/system-settings/components/settings-page'
import { Tickets } from '@/features/tickets'
import { UsageLogs } from '@/features/usage-logs'
import { AuditLogs } from '@/features/usage-logs/audit'
import { BillingHistoryDialog } from '@/features/wallet/components/dialogs/billing-history-dialog'
import { WalletStatsCard } from '@/features/wallet/components/wallet-stats-card'
import { RechargePanel } from '@/features/wallet/recharge-panel'
import { useSearchPage } from '@/hooks/use-editor-page'
import { useIsSidebarModuleVisible } from '@/hooks/use-sidebar-config'
import { useStatus } from '@/hooks/use-status'
import { getCurrencyLabel } from '@/lib/currency'
import {
  formatQuota,
  formatTimestamp,
  parseQuotaFromDollars,
} from '@/lib/format'
import { useAuthStore } from '@/stores/auth-store'

import { useTeamData, type TeamOverview, type Entry } from './api'
import { TeamMembers, TeamOperation } from './members'
import { TeamPlayground } from './playground'
import { TeamWorkspace, teamPages } from './workspace'
import { Workspaces } from './workspaces'

function TeamWallet({ info }: { info: TeamOverview }) {
  const { t } = useTranslation()
  const { team, role } = info
  const query = useTeamData<Entry[]>(`/${team.id}/view/wallet`)
  const showHistory = useSearch({
    strict: false,
    select: (search) => search.show_history === true,
  })
  const { openPage, closePage } = useSearchPage('show_history')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState(() => crypto.randomUUID())
  const amountId = useId()
  const units = parseQuotaFromDollars(Number(amount))
  const done = () => {
    setAmount('')
    setReference(crypto.randomUUID())
  }
  return (
    <div className='flex w-full min-w-0 flex-col gap-4'>
      <WalletStatsCard
        myAllowance={info.my_available_quota}
        balanceDetail={
          team.reserved > 0
            ? `${t('Available balance')}: ${formatQuota(
                team.balance - team.reserved,
                t
              )}`
            : undefined
        }
        user={{
          quota: team.balance,
          used_quota: info.used_quota,
          request_count: info.request_count,
        }}
      />
      {role === 'owner' && (
        <Card data-card-hover='false' className='@container'>
          <CardHeader>
            <CardTitle>{t('Wallet transfers')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className='grid min-w-0 gap-3 @2xl:grid-cols-[minmax(0,1fr)_auto_auto] @2xl:items-end'>
              <Field>
                <FieldLabel htmlFor={amountId}>
                  {t('Amount')} ({getCurrencyLabel(t)})
                </FieldLabel>
                <Input
                  id={amountId}
                  type='number'
                  step='any'
                  min='0'
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value)
                    setReference(crypto.randomUUID())
                  }}
                />
              </Field>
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
          </CardContent>
        </Card>
      )}
      {role === 'owner' && (
        <>
          <RechargePanel
            teamId={team.id}
            onRefresh={() => query.refetch()}
            onOpenBilling={() => openPage({ show_history: true })}
          />
          {showHistory && (
            <BillingHistoryDialog
              teamId={team.id}
              open
              onOpenChange={(next) => {
                if (!next) closePage()
              }}
            />
          )}
        </>
      )}
      <Card data-card-hover='false' className='gap-3'>
        <CardHeader>
          <CardTitle>{t('Team transfers')}</CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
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
  key_reissued: 'Reissue API key',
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
  const uid = useAuthStore((s) => s.auth.user?.id)
  const { status, loading } = useStatus()
  const visible = useIsSidebarModuleVisible(teamPages[section] ?? '')
  const valid =
    Number.isSafeInteger(id) &&
    id > 0 &&
    !!status?.team_workspaces_enabled &&
    visible &&
    Object.hasOwn(teamPages, section)
  const query = useTeamData<TeamOverview>(`/${id}/view/overview`, valid)
  const info = query.data
  if (loading && !status) return <LoadingState />
  if (
    !valid ||
    query.isError ||
    (info &&
      ((section === 'members' && !info.can_manage_members) ||
        (section === 'users' && !info.can_read_all_logs)))
  ) {
    return (
      <ErrorState
        className='bg-card rounded-panel shadow-panel'
        title={t('Team access denied')}
        action={
          <Button render={<Link to='/workspaces' />}>{t('Workspaces')}</Button>
        }
      />
    )
  }
  if (!info) return <LoadingState />
  let page
  switch (section) {
    case 'workspaces':
      page = <Workspaces />
      break
    case 'overview':
    case 'analytics':
    case 'users':
    case 'flow':
      page = <Dashboard />
      break
    case 'keys':
      page = <ApiKeys />
      break
    case 'logs':
    case 'tasks':
      page = <UsageLogs />
      break
    case 'audit':
      page = <AuditLogs />
      break
    case 'members':
      page = <TeamMembers info={info} />
      break
    case 'tickets':
      page = <Tickets scope={id} id={ticket} />
      break
    case 'playground':
      page = <TeamPlayground info={info} />
      break
    case 'settings':
      page = (
        <SettingsPageFrame title={t('Team settings')} grouped>
          <TeamMembers info={info} settings />
        </SettingsPageFrame>
      )
      break
    case 'wallet':
      page = (
        <SectionPageLayout>
          <SectionPageLayout.Title>{t('Wallet')}</SectionPageLayout.Title>
          <SectionPageLayout.Content>
            <TeamWallet info={info} />
          </SectionPageLayout.Content>
        </SectionPageLayout>
      )
      break
    default:
      return <EmptyState title={t('Not found')} />
  }
  return (
    <TeamWorkspace
      key={[
        uid,
        id,
        info.membership_generation,
        info.role,
        info.can_manage_members,
        info.can_read_all_logs,
      ].join(':')}
      value={info}
    >
      {page}
    </TeamWorkspace>
  )
}
