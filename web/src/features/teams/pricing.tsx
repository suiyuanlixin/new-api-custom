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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useStatus } from '@/hooks/use-status'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { useTeamData, type Team } from './api'
import { TeamOperation } from './members'

export function TeamPricing() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(0)
  const [group, setGroup] = useState('')
  const role = useAuthStore((s) => s.auth.user?.role)
  const { status } = useStatus()
  const enabled = !!status?.team_workspaces_enabled && role === ROLE.SUPER_ADMIN
  const query = useTeamData<{ teams: Team[]; groups: Record<string, number> }>(
    '/pricing',
    enabled && open
  )
  if (!enabled) return null
  return (
    <>
      <Button variant='outline' onClick={() => setOpen(true)}>
        {t('Team pricing')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen} title={t('Team pricing')}>
        {query.isError && <ErrorState onRetry={() => void query.refetch()} />}
        {query.isPending && <LoadingState />}
        {!query.isError && query.data && (
          <div className='grid gap-3'>
            <label>
              {t('Team')}
              <NativeSelect
                value={selected}
                onChange={(e) => {
                  const id = Number(e.target.value)
                  setSelected(id)
                  setGroup(
                    query.data.teams.find((v) => v.id === id)?.pricing_group ??
                      ''
                  )
                }}
              >
                <NativeSelectOption value={0}>
                  {t('Select team')}
                </NativeSelectOption>
                {query.data.teams.map((v) => (
                  <NativeSelectOption key={v.id} value={v.id}>
                    {v.name} (#{v.id})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <label>
              {t('Pricing group')}
              <NativeSelect
                value={group}
                onChange={(e) => setGroup(e.target.value)}
              >
                <NativeSelectOption value=''>—</NativeSelectOption>
                {Object.keys(query.data.groups).map((g) => (
                  <NativeSelectOption key={g} value={g}>
                    {g}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <TeamOperation
              label={t('Save changes')}
              description={`${query.data.teams.find((v) => v.id === selected)?.name} · ${group}`}
              operation={{ team_id: selected, action: 'pricing', group }}
              request={{
                path: `/${selected}/pricing`,
                method: 'patch',
                data: { group },
              }}
              disabled={!selected || !group}
              onDone={() => setOpen(false)}
            />
          </div>
        )}
      </Dialog>
    </>
  )
}
