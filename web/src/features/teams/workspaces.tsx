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
import { SidebarNavSection } from '@/components/layout/components/nav-group'
import { SectionPageLayout } from '@/components/layout/components/section-page-layout'
import { LoadingState } from '@/components/loading-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { useEditorPage } from '@/hooks/use-editor-page'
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
import { teamIdFromPath, useTeamWorkspace } from './workspace'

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
  const label = id ? (info.data?.team.name ?? t('Team')) : t('Personal')
  const accessibleLabel = `${t('Switch workspace')}: ${label}`
  const chooserPath = id ? `/teams/${id}/workspaces` : '/workspaces'
  return (
    <SidebarNavSection title={t('Workspaces')}>
      <SidebarMenuItem>
        <SidebarMenuButton
          isActive={pathname === chooserPath}
          tooltip={accessibleLabel}
          aria-label={accessibleLabel}
          render={
            id ? (
              <Link
                to='/teams/$teamId/$section'
                params={{ teamId: String(id), section: 'workspaces' }}
                onClick={onSwitch}
              />
            ) : (
              <Link to='/workspaces' onClick={onSwitch} />
            )
          }
        >
          <Icon aria-hidden />
          {!compact && (
            <>
              <span className='min-w-0 flex-1 truncate'>{label}</span>
              <ArrowLeftRight aria-hidden className='text-muted-foreground' />
            </>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarNavSection>
  )
}

function WorkspaceCard({ team, current }: { team?: Team; current: boolean }) {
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
      aria-current={current || undefined}
      className={cn(
        'group/workspace rounded-panel block min-w-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
        current && 'ring-2 ring-ring'
      )}
    >
      <Card
        data-card-hover={!current}
        className={cn('h-full min-w-0 gap-3', current && 'bg-tone-blue')}
      >
        <CatalogCardHeader
          title={title}
          subtitle={current ? `${subtitle} · ${t('Current')}` : subtitle}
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
  const currentTeamId = useTeamWorkspace()?.team.id
  const query = useTeamData<TeamIndex>('')
  const action = useTeamAction()
  const nav = useNavigate()
  const { editor, openEditor, closeEditor } = useEditorPage('team')
  const creating = editor === 'new'
  const [join, setJoin] = useState('')
  const hash = useLocation({ select: (location) => location.hash })
  useEffect(() => {
    const pending = takeTeamInvitation()
    const fragment = invitationInFragment(hash)
    const token = fragment ?? pending
    // The external invitation is consumed exactly once, then removed from
    // browser storage and the URL. A render-time read would consume it twice.
    // eslint-disable-next-line react/set-state-in-effect
    if (token) setJoin(token)
    if (fragment) {
      void nav({ replace: true, search: true, hash: '' })
    }
  }, [hash, nav])
  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('Workspaces')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button size='sm' onClick={() => openEditor('new')}>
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
              <div className='grid grid-cols-1 gap-3 sm:gap-4 @min-[42rem]/content:grid-cols-2 @min-[64rem]/content:grid-cols-3'>
                <WorkspaceCard current={currentTeamId === undefined} />
                {query.data.teams.map((team) => (
                  <WorkspaceCard
                    key={team.id}
                    team={team}
                    current={team.id === currentTeamId}
                  />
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
            page
            title={t('Create team')}
            open={creating}
            onOpenChange={(open) => !open && closeEditor()}
          >
            {creating && (
              <TeamSettingsForm
                onSaved={() => closeEditor({ ignoreBlocker: true })}
              />
            )}
          </Dialog>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
