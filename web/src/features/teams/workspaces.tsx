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
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeftRight,
  ChevronRight,
  Plus,
  UserRound,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CatalogCardHeader } from '@/components/catalog-card-header'
import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout/components/section-page-layout'
import { LoadingState } from '@/components/loading-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { useStatus } from '@/hooks/use-status'
import { cn } from '@/lib/utils'

import {
  useTeamAction,
  useTeamData,
  type Team,
  type TeamIndex,
  type TeamOverview,
} from './api'
import { invitationInFragment, takeTeamInvitation } from './join-link'
import { TeamSettingsForm } from './settings-form'
import { teamIdFromPath } from './workspace'

export function WorkspaceSwitcher({
  compact = false,
  onSwitch,
}: {
  compact?: boolean
  onSwitch?: () => void
}) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const pathname = useLocation({ select: (l) => l.pathname })
  const id = teamIdFromPath(pathname)
  const info = useTeamData<TeamOverview>(
    `/${id}/view/overview`,
    !!id && !!status?.team_workspaces_enabled
  )
  if (!status?.team_workspaces_enabled) return null
  const Icon = id ? Users : UserRound
  let label = t('Personal')
  if (id) label = info.data?.team.name ?? t('Team')
  if (pathname === '/workspaces') label = t('Workspaces')
  return (
    <SidebarMenu className='px-2 pb-2 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0'>
      <SidebarMenuItem>
        <SidebarMenuButton
          isActive={pathname === '/workspaces'}
          size='lg'
          tooltip={t('Switch workspace')}
          aria-label={t('Switch workspace')}
          render={<Link to='/workspaces' onClick={onSwitch} />}
        >
          <Icon aria-hidden />
          {!compact && (
            <>
              <span className='grid min-w-0 flex-1 gap-0.5'>
                <span className='text-muted-foreground truncate text-xs'>
                  {t('Switch workspace')}
                </span>
                <span className='truncate font-medium'>{label}</span>
              </span>
              <ArrowLeftRight aria-hidden className='text-muted-foreground' />
            </>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

function WorkspaceCard({ team }: { team?: Team }) {
  const { t } = useTranslation()
  const title = team?.name ?? t('Personal')
  const subtitle = team
    ? { owner: t('Owner'), admin: t('Administrator'), member: t('Member') }[
        team.role
      ]
    : t('Personal use')
  return (
    <Link
      {...(team
        ? {
            to: '/teams/$teamId/$section' as const,
            params: { teamId: String(team.id), section: 'overview' },
          }
        : {
            to: '/dashboard/$section' as const,
            params: { section: 'overview' },
          })}
      aria-label={title}
      className='group/workspace focus-visible:ring-ring block min-w-0 focus-visible:ring-2 focus-visible:outline-none'
    >
      <Card className='h-full min-w-0 gap-3'>
        <CatalogCardHeader
          title={title}
          subtitle={subtitle}
          icon={team ? <Users /> : <UserRound />}
          initial={title.slice(0, 1)}
        >
          <span
            aria-hidden
            className={cn(
              buttonVariants({ variant: 'outline', size: 'icon' }),
              'text-muted-foreground size-8 shrink-0 p-1 group-hover/workspace:text-foreground'
            )}
          >
            <ChevronRight className='size-4' />
          </span>
        </CatalogCardHeader>
        <CardContent className='text-muted-foreground line-clamp-2 text-sm wrap-anywhere'>
          {team
            ? team.description || t('No description')
            : t('Manage your personal API keys, usage and wallet.')}
        </CardContent>
      </Card>
    </Link>
  )
}

export function Workspaces() {
  const { t } = useTranslation()
  const query = useTeamData<TeamIndex>('')
  const action = useTeamAction()
  const nav = useNavigate()
  const [creating, setCreating] = useState(false)
  const [join, setJoin] = useState('')
  const hash = useLocation({ select: (location) => location.hash })
  useEffect(() => {
    const pending = takeTeamInvitation()
    const fragment = invitationInFragment(hash)
    const token = fragment ?? pending
    if (token) setJoin(token)
    if (fragment) {
      void nav({ to: '/workspaces', replace: true, search: true, hash: '' })
    }
  }, [hash, nav])
  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('Workspaces')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button size='sm' onClick={() => setCreating(true)}>
          <Plus />
          {t('Create team')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        <div className='space-y-4'>
          {join && (
            <Card>
              <CardContent>
                <Button
                  disabled={action.isPending}
                  onClick={() =>
                    action.mutate(
                      { path: '/join', data: { token: join } },
                      { onSuccess: () => setJoin('') }
                    )
                  }
                >
                  {t('Request to join')}
                </Button>
              </CardContent>
            </Card>
          )}
          {query.isPending && <LoadingState />}
          {query.isError && (
            <ErrorState
              title={t('Team access denied')}
              onRetry={() => void query.refetch()}
            />
          )}
          {!query.isError && query.data && (
            <>
              <div className='grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3'>
                <WorkspaceCard />
                {query.data.teams.map((team) => (
                  <WorkspaceCard key={team.id} team={team} />
                ))}
              </div>
              {query.data.invites.map((inv) => (
                <Card key={inv.id}>
                  <CardContent className='flex flex-wrap items-center gap-3'>
                    <strong>{inv.team_name}</strong>
                    {[true, false].map((accept) => (
                      <Button
                        key={String(accept)}
                        variant='outline'
                        disabled={action.isPending}
                        onClick={() =>
                          action.mutate({
                            path: '/'.concat(
                              String(inv.team_id),
                              '/requests/',
                              String(inv.id)
                            ),
                            data: { accept },
                          })
                        }
                      >
                        {accept ? t('Accept') : t('Decline')}
                      </Button>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </>
          )}
          <Dialog
            title={t('Create team')}
            contentClassName='sm:max-w-md'
            open={creating}
            onOpenChange={setCreating}
          >
            {creating && (
              <TeamSettingsForm
                onSaved={(id) => {
                  setCreating(false)
                  if (id) {
                    void nav({
                      to: '/teams/$teamId/$section',
                      params: { teamId: String(id), section: 'overview' },
                    })
                  }
                }}
              />
            )}
          </Dialog>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
