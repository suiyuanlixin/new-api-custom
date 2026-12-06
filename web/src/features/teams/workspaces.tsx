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
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import { useTeamAction, useTeamData, type TeamIndex } from './api'
import { invitationInFragment, takeTeamInvitation } from './join-link'
import { TeamSettingsForm } from './settings-form'

export function Workspaces() {
  const { t } = useTranslation()
  const query = useTeamData<TeamIndex>('')
  const action = useTeamAction()
  const nav = useNavigate()
  const [creating, setCreating] = useState(false)
  const [join, setJoin] = useState('')
  useEffect(() => {
    const pending = takeTeamInvitation()
    const token = invitationInFragment(window.location.hash) ?? pending
    if (token) {
      setJoin(token)
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search
      )
    }
  }, [])
  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>{t('Workspaces')}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button onClick={() => setCreating(true)}>{t('Create team')}</Button>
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
              <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
                <Card>
                  <CardHeader>
                    <CardTitle>{t('Personal')}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Button
                      variant='outline'
                      render={
                        <Link
                          to='/dashboard/$section'
                          params={{ section: 'overview' }}
                        />
                      }
                    >
                      {t('Overview')}
                    </Button>
                  </CardContent>
                </Card>
                {query.data?.teams.map((team) => (
                  <Card key={team.id}>
                    <CardHeader>
                      <CardTitle>{team.name}</CardTitle>
                    </CardHeader>
                    <CardContent className='space-y-3'>
                      <p>{team.description}</p>
                      <Button
                        variant='outline'
                        render={
                          <Link
                            to='/teams/$teamId/$section'
                            params={{
                              teamId: String(team.id),
                              section: 'overview',
                            }}
                          />
                        }
                      >
                        {t('Open workspace')}
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {query.data?.invites.map((inv) => (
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
            open={creating}
            onOpenChange={setCreating}
          >
            {creating && (
              <TeamSettingsForm
                onSaved={() => {
                  setCreating(false)
                  void nav({ to: '/workspaces' })
                }}
              />
            )}
          </Dialog>
        </div>
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
