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

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { getCurrencyLabel } from '@/lib/currency'
import { parseQuotaFromDollars, quotaUnitsToDollars } from '@/lib/format'

import { useTeamAction, type Team } from './api'

export function TeamSettingsForm({
  team,
  onSaved,
}: {
  team?: Team
  onSaved?: () => void
}) {
  const { t } = useTranslation()
  const action = useTeamAction()
  const [memberKeys, setMemberKeys] = useState(team?.member_keys ?? false)
  const currency = getCurrencyLabel(t)
  return (
    <form
      className='grid gap-4'
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        const limit = (key: string) =>
          f.get(key) === '' ? null : parseQuotaFromDollars(Number(f.get(key)))
        action.mutate(
          {
            path: team ? `/${team.id}/settings` : '',
            method: team ? 'patch' : 'post',
            data: {
              name: f.get('name'),
              description: f.get('description'),
              daily_limit: limit('day'),
              monthly_limit: limit('month'),
              member_keys: memberKeys,
            },
          },
          { onSuccess: onSaved }
        )
      }}
    >
      <label>
        {t('Team name')}
        <Input name='name' required maxLength={80} defaultValue={team?.name} />
      </label>
      <label>
        {t('Description')}
        <Textarea
          name='description'
          maxLength={512}
          defaultValue={team?.description}
        />
      </label>
      <div className='grid gap-3 sm:grid-cols-2'>
        {[
          ['day', t('Daily limit'), team?.daily_limit],
          ['month', t('Monthly limit'), team?.monthly_limit],
        ].map(([key, title, value]) => (
          <label key={String(key)}>
            {title} ({currency})
            <Input
              name={String(key)}
              type='number'
              min='0'
              step='any'
              placeholder={t('Unlimited')}
              defaultValue={
                typeof value === 'number' ? quotaUnitsToDollars(value) : ''
              }
            />
          </label>
        ))}
      </div>
      <label className='flex items-center justify-between gap-3'>
        {t('Allow members to create API keys')}
        <Switch checked={memberKeys} onCheckedChange={setMemberKeys} />
      </label>
      <Button type='submit' disabled={action.isPending}>
        {team ? t('Save changes') : t('Create team')}
      </Button>
    </form>
  )
}
