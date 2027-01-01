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
import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FormNavigationGuard } from '@/features/system-settings/components/form-navigation-guard'
import {
  SettingsFormGrid,
  SettingsFormGridItem,
} from '@/features/system-settings/components/settings-form-layout'
import { SettingsPageFormActions } from '@/features/system-settings/components/settings-page-context'
import { getCurrencyLabel } from '@/lib/currency'
import { parseQuotaFromDollars, quotaUnitsToDollars } from '@/lib/format'

import { useTeamAction, type Team } from './api'
import {
  teamSettingsSchema,
  type TeamSettingsValues,
} from './lib/team-settings'

type TeamSettingsFormProps =
  | { team: Team; onSaved: () => void }
  | {
      team?: undefined
      onCancel: () => void
      onCreated: (team: Team) => void
    }

export function TeamSettingsForm(props: TeamSettingsFormProps) {
  const { t } = useTranslation()
  const team = props.team
  const prefix = useId()
  const form = useRef<HTMLFormElement>(null)
  const action = useTeamAction({ refetchOnSuccess: !!team })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<TeamSettingsValues>({
    resolver: team ? undefined : zodResolver(teamSettingsSchema),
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
    },
  })
  const currency = getCurrencyLabel(t)
  return (
    <form
      ref={form}
      aria-label={team ? undefined : t('Create team')}
      noValidate={!team}
      className={team ? 'w-full space-y-5' : 'w-full space-y-3'}
      onSubmit={handleSubmit((values) => {
        if (action.isPending) return
        const name = values.name.trim()
        const description = values.description.trim()
        action.mutate(
          {
            path: team ? `/${team.id}/settings` : '',
            method: team ? 'patch' : 'post',
            data: {
              name,
              description,
              ...(team && {
                daily_limit:
                  values.day === ''
                    ? null
                    : parseQuotaFromDollars(Number(values.day)),
                monthly_limit:
                  values.month === ''
                    ? null
                    : parseQuotaFromDollars(Number(values.month)),
              }),
            },
          },
          {
            onSuccess: (result) => {
              reset({ ...values, name, description })
              if (props.team) {
                props.onSaved()
                return
              }
              // The create response omits the membership role. The creator is the owner.
              props.onCreated({
                ...(result as Omit<Team, 'role'>),
                role: 'owner',
              })
            },
          }
        )
      })}
    >
      {!team && <FormNavigationGuard when={isDirty} />}
      {team && (
        <SettingsPageFormActions
          onSave={() => form.current?.requestSubmit()}
          isSaving={action.isPending}
          isSaveDisabled={!isDirty}
        />
      )}
      <SettingsFormGrid className={team ? undefined : 'gap-2 md:gap-2'}>
        <SettingsFormGridItem span='full'>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor={`${prefix}name`}>{t('Team name')}</FieldLabel>
            <Input
              id={`${prefix}name`}
              required
              maxLength={80}
              readOnly={!team && action.isPending}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? `${prefix}error` : undefined}
              {...register('name')}
            />
            {errors.name && (
              <FieldError id={`${prefix}error`}>
                {t('Please enter a name')}
              </FieldError>
            )}
          </Field>
        </SettingsFormGridItem>
        <SettingsFormGridItem span='full'>
          <Field>
            <FieldLabel htmlFor={`${prefix}description`}>
              {team ? t('Description') : t('Team description (optional)')}
            </FieldLabel>
            <Textarea
              id={`${prefix}description`}
              maxLength={512}
              readOnly={!team && action.isPending}
              className={team ? undefined : 'max-h-24 min-h-14 resize-none'}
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
          </>
        )}
      </SettingsFormGrid>
      {!props.team && (
        <div className='flex flex-wrap justify-end gap-2'>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={action.isPending}
            onClick={props.onCancel}
          >
            {t('Cancel')}
          </Button>
          <Button type='submit' size='sm' disabled={action.isPending}>
            {action.isPending ? t('Creating...') : t('Create team')}
          </Button>
        </div>
      )}
    </form>
  )
}
