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
import { useId, useRef } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  SettingsFormGrid,
  SettingsFormGridItem,
  SettingsSwitchField,
} from '@/features/system-settings/components/settings-form-layout'
import { SettingsPageFormActions } from '@/features/system-settings/components/settings-page-context'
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
  const form = useRef<HTMLFormElement>(null)
  const action = useTeamAction()
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm({
    defaultValues: {
      name: team?.name ?? '',
      description: team?.description ?? '',
      day:
        team?.daily_limit == null
          ? ''
          : String(quotaUnitsToDollars(team.daily_limit)),
      month:
        team?.monthly_limit == null
          ? ''
          : String(quotaUnitsToDollars(team.monthly_limit)),
      memberKeys: team?.member_keys ?? false,
    },
  })
  const currency = getCurrencyLabel(t)
  return (
    <form
      ref={form}
      className='w-full space-y-5'
      onSubmit={handleSubmit((values) => {
        if (action.isPending) return
        action.mutate(
          {
            path: team ? `/${team.id}/settings` : '',
            method: team ? 'patch' : 'post',
            data: {
              name: values.name.trim(),
              description: values.description.trim(),
              ...(team && {
                daily_limit:
                  values.day === ''
                    ? null
                    : parseQuotaFromDollars(Number(values.day)),
                monthly_limit:
                  values.month === ''
                    ? null
                    : parseQuotaFromDollars(Number(values.month)),
                member_keys: values.memberKeys,
              }),
            },
          },
          {
            onSuccess: (result) => {
              reset({
                ...values,
                name: values.name.trim(),
                description: values.description.trim(),
              })
              onSaved?.((result as Team | null)?.id)
            },
          }
        )
      })}
    >
      {team && (
        <SettingsPageFormActions
          onSave={() => form.current?.requestSubmit()}
          isSaving={action.isPending}
          isSaveDisabled={!isDirty}
        />
      )}
      <SettingsFormGrid>
        <SettingsFormGridItem span='full'>
          <Field>
            <FieldLabel htmlFor={`${prefix}name`}>{t('Team name')}</FieldLabel>
            <Input
              id={`${prefix}name`}
              required
              maxLength={80}
              {...register('name')}
            />
          </Field>
        </SettingsFormGridItem>
        <SettingsFormGridItem span='full'>
          <Field>
            <FieldLabel htmlFor={`${prefix}description`}>
              {t('Description')}
            </FieldLabel>
            <Textarea
              id={`${prefix}description`}
              maxLength={512}
              {...register('description')}
            />
          </Field>
        </SettingsFormGridItem>
        {team && (
          <>
            {(
              [
                ['day', t('Daily limit')],
                ['month', t('Monthly limit')],
              ] as const
            ).map(([key, title]) => (
              <Field key={key}>
                <FieldLabel htmlFor={prefix + key}>
                  {title} ({currency})
                </FieldLabel>
                <Input
                  id={prefix + key}
                  type='number'
                  min='0'
                  step='any'
                  placeholder={t('Unlimited')}
                  {...register(key)}
                />
              </Field>
            ))}
            <SettingsFormGridItem span='full'>
              <Controller
                control={control}
                name='memberKeys'
                render={({ field }) => (
                  <SettingsSwitchField
                    controlId={`${prefix}keys`}
                    label={t('Allow members to create API keys')}
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </SettingsFormGridItem>
          </>
        )}
      </SettingsFormGrid>
      {!team && (
        <div className='flex justify-end'>
          <Button type='submit' disabled={action.isPending}>
            {t('Create team')}
          </Button>
        </div>
      )}
    </form>
  )
}
