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
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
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
  onSaved?: (id?: number) => void
}) {
  const { t } = useTranslation()
  const prefix = useId()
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
              ...(team && {
                daily_limit: limit('day'),
                monthly_limit: limit('month'),
                member_keys: memberKeys,
              }),
            },
          },
          { onSuccess: (result) => onSaved?.((result as Team | null)?.id) }
        )
      }}
    >
      <Field>
        <FieldLabel htmlFor={`${prefix}name`}>{t('Team name')}</FieldLabel>
        <Input
          id={`${prefix}name`}
          name='name'
          required
          maxLength={80}
          defaultValue={team?.name}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${prefix}description`}>
          {t('Description')}
        </FieldLabel>
        <Textarea
          id={`${prefix}description`}
          name='description'
          maxLength={512}
          defaultValue={team?.description}
        />
      </Field>
      {team && (
        <>
          <div className='grid gap-3 sm:grid-cols-2'>
            {[
              ['day', t('Daily limit'), team?.daily_limit],
              ['month', t('Monthly limit'), team?.monthly_limit],
            ].map(([key, title, value]) => (
              <Field key={String(key)}>
                <FieldLabel htmlFor={prefix + key}>
                  {title} ({currency})
                </FieldLabel>
                <Input
                  id={prefix + key}
                  name={String(key)}
                  type='number'
                  min='0'
                  step='any'
                  placeholder={t('Unlimited')}
                  defaultValue={
                    typeof value === 'number' ? quotaUnitsToDollars(value) : ''
                  }
                />
              </Field>
            ))}
          </div>
          <label className='flex items-center justify-between gap-3'>
            {t('Allow members to create API keys')}
            <Switch checked={memberKeys} onCheckedChange={setMemberKeys} />
          </label>
        </>
      )}
      <Button
        className='justify-self-start'
        type='submit'
        disabled={action.isPending}
      >
        {team ? t('Save changes') : t('Create team')}
      </Button>
    </form>
  )
}
