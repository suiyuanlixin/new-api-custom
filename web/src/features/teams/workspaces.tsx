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
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeftRight,
  ChevronRight,
  Plus,
  UserRound,
  Users,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CatalogCardHeader } from '@/components/catalog-card-header'
import { ErrorState } from '@/components/error-state'
import { SidebarNavSection } from '@/components/layout/components/nav-group'
import { SectionPageLayout } from '@/components/layout/components/section-page-layout'
import { LoadingState } from '@/components/loading-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { useEditorPage } from '@/hooks/use-editor-page'
import { useStatus } from '@/hooks/use-status'
import { getServerErrorStatus } from '@/lib/server-error-message'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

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
      data-team-id={team?.id}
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
        'group/workspace rounded-panel block min-w-0 scroll-my-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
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
  const uid = useAuthStore((s) => s.auth.user?.id)
  const cache = useQueryClient()
  const query = useTeamData<TeamIndex>('')
  const denied =
    query.isError &&
    [401, 403, 404].includes(getServerErrorStatus(query.error) ?? 0)
  const index = denied ? undefined : query.data
  const action = useTeamAction()
  const nav = useNavigate()
  const { editor, openEditor, closeEditor } = useEditorPage('team')
  const creating = editor === 'new' && !!index
  const createId = useId()
  const grid = useRef<HTMLDivElement>(null)
  const createButton = useRef<HTMLButtonElement>(null)
  const createCard = useRef<HTMLDivElement>(null)
  const focusAfterClose = useRef<number | 'trigger' | null>(null)
  const [unrefreshedAt, setUnrefreshedAt] = useState<number>()
  const [join, setJoin] = useState('')
  const hash = useLocation({ select: (location) => location.hash })

  function focusCreateCard() {
    const card = createCard.current
    card?.scrollIntoView({ block: 'nearest' })
    card
      ?.querySelector<HTMLInputElement>('input[name="name"]')
      ?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (creating) {
      focusAfterClose.current = 'trigger'
      focusCreateCard()
      return
    }
    const destination = focusAfterClose.current
    if (destination === null) return
    focusAfterClose.current = null
    // Browser Back restores the old scroll position after the route changes.
    const frame = requestAnimationFrame(() => {
      const target =
        destination === 'trigger'
          ? createButton.current
          : grid.current?.querySelector<HTMLAnchorElement>(
              `[data-team-id="${destination}"]`
            )
      target?.scrollIntoView({ block: 'nearest' })
      target?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [creating])

  async function onCreated(team: Team) {
    // Personal and team views have different suffixes on the same user's index key.
    cache.setQueriesData<TeamIndex>(
      { queryKey: ['teams', uid, ''] },
      (current) => {
        if (!current || current.teams.some((item) => item.id === team.id)) {
          return current
        }
        return { ...current, teams: [...current.teams, team] }
      }
    )
    focusAfterClose.current = team.id
    closeEditor({ ignoreBlocker: true })
    const result = await query.refetch()
    // Failed retries keep the same data timestamp until the list loads again.
    if (result.isError) setUnrefreshedAt(result.dataUpdatedAt)
  }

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
        <Button
          ref={createButton}
          size='sm'
          aria-expanded={creating}
          aria-controls={creating ? createId : undefined}
          disabled={!index}
          onClick={() => (creating ? focusCreateCard() : openEditor('new'))}
        >
          <Plus aria-hidden />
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
          {index && (
            <>
              <div
                ref={grid}
                className='grid grid-cols-1 gap-3 has-[form]:items-start sm:gap-4 @min-[42rem]/content:grid-cols-2 @min-[64rem]/content:grid-cols-3'
              >
                <WorkspaceCard current={currentTeamId === undefined} />
                {index.teams.map((team) => (
                  <WorkspaceCard
                    key={team.id}
                    team={team}
                    current={team.id === currentTeamId}
                  />
                ))}
                {creating && (
                  <Card
                    id={createId}
                    ref={createCard}
                    data-card-hover='false'
                    className='min-w-0 scroll-my-4'
                  >
                    <CardContent>
                      <TeamSettingsForm
                        onCancel={() => closeEditor()}
                        onCreated={onCreated}
                      />
                    </CardContent>
                  </Card>
                )}
              </div>
              {index.invites.map((inv) => (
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
          {query.isError && (
            <ErrorState
              title={denied ? t('Team access denied') : t('Failed to load')}
              description={
                !denied && unrefreshedAt === query.dataUpdatedAt
                  ? t(
                      'Team created, but the workspace list could not be refreshed.'
                    )
                  : undefined
              }
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          )}
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
