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
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import {
  SideDrawerSection,
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
  sideDrawerFooterClassName,
} from '@/components/drawer-layout'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetHeader,
  SheetFooter,
  SheetDescription,
  SheetClose,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { FormNavigationGuard } from '@/features/system-settings/components/form-navigation-guard'
import { SettingsSwitchField } from '@/features/system-settings/components/settings-form-layout'
import { getCurrencyDisplay, getCurrencyLabel } from '@/lib/currency'
import { parseQuotaFromDollars, quotaUnitsToDollars } from '@/lib/format'

import { useTeamAction, type Member, type MemberEdit } from './api'

export function MemberEditor({
  teamId,
  member,
  owner,
  stale,
  reload,
  onClose,
  onSaved,
  refresh,
}: {
  teamId: number
  member: Member
  owner: boolean
  stale: boolean
  reload: () => void
  onClose: () => void
  onSaved: () => void
  refresh: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const action = useTeamAction()
  const verification = useSecureVerification()
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { isDirty, dirtyFields, isSubmitting },
  } = useForm({
    defaultValues: {
      nickname: member.nickname,
      remark: member.remark,
      amount: String(quotaUnitsToDollars(member.available_quota)),
      restrictions: member.admin_restrictions,
    },
  })
  const currencyLabel = getCurrencyLabel(t)
  const tokensOnly = getCurrencyDisplay().meta.kind === 'tokens'
  const permissions = [
    [1, t('Manage members')],
    [2, t('View all usage logs')],
  ] as const
  const restrictions = useWatch({ control, name: 'restrictions' })
  const busy = isSubmitting || action.isPending || verification.isActive
  return (
    <>
      <Sheet
        open={!verification.isActive}
        onOpenChange={(open) => {
          if (!open && !busy) onClose()
        }}
      >
        <SheetContent page className={sideDrawerContentClassName()}>
          <FormNavigationGuard when={isDirty} />
          <SheetHeader className={sideDrawerHeaderClassName()}>
            <SheetTitle>{t('Edit member')}</SheetTitle>
            <SheetDescription>{member.username}</SheetDescription>
          </SheetHeader>
          <form
            id={id}
            className={sideDrawerFormClassName()}
            onSubmit={handleSubmit(async (values) => {
              if (stale || !isDirty || busy) return
              const edit: MemberEdit = {
                generation: member.generation,
                revision: member.revision,
                nickname: values.nickname.trim(),
                remark: values.remark.trim(),
              }
              if (member.role !== 'owner' && dirtyFields.amount) {
                const amount = Number(values.amount)
                const units = parseQuotaFromDollars(amount)
                if (
                  !Number.isFinite(amount) ||
                  amount < 0 ||
                  (tokensOnly && !Number.isInteger(amount)) ||
                  !Number.isSafeInteger(units) ||
                  units < 0 ||
                  (amount > 0 && units === 0)
                ) {
                  toast.error(t('Invalid amount'))
                  return
                }
                if (units !== member.available_quota) {
                  edit.available_quota = units
                }
              }
              if (
                owner &&
                member.role === 'admin' &&
                values.restrictions !== member.admin_restrictions
              ) {
                edit.admin_restrictions = values.restrictions
              }
              const data = { action: 'edit_member', edit }
              let proof: string | undefined
              if (
                edit.available_quota !== undefined ||
                edit.admin_restrictions !== undefined
              ) {
                const details = [member.username]
                if (edit.available_quota !== undefined) {
                  details.push(
                    `${t('Available allowance')}: ${values.amount} ${currencyLabel}`
                  )
                }
                if (edit.admin_restrictions !== undefined) {
                  for (const [bit, label] of permissions) {
                    if (
                      (edit.admin_restrictions ^ member.admin_restrictions) &
                      bit
                    ) {
                      details.push(
                        `${label}: ${edit.admin_restrictions & bit ? t('Disabled') : t('Enabled')}`
                      )
                    }
                  }
                }
                const result = await verification.requestVerification({
                  scope: 'team.operation',
                  context: {
                    team_id: teamId,
                    target_id: member.user_id,
                    ...data,
                  },
                  title: t('Edit member'),
                  description: details.join(' / '),
                })
                if (!result) return
                proof = result.proof_token
              }
              action.mutate(
                {
                  path: `/${teamId}/members/${member.user_id}`,
                  method: 'patch',
                  data,
                  proof,
                },
                {
                  onSuccess: () => {
                    toast.success(t('Saved'))
                    onSaved()
                  },
                  onError: refresh,
                }
              )
            })}
          >
            <SideDrawerSection>
              <Field>
                <FieldLabel htmlFor={`${id}-name`}>
                  {t('Team nickname')}
                </FieldLabel>
                <Input
                  id={`${id}-name`}
                  maxLength={80}
                  placeholder={member.username}
                  {...register('nickname')}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-remark`}>{t('Remark')}</FieldLabel>
                <Textarea
                  id={`${id}-remark`}
                  maxLength={512}
                  {...register('remark')}
                />
                <FieldDescription>
                  {t('Only visible to member managers.')}
                </FieldDescription>
              </Field>
              {member.role !== 'owner' && (
                <Field>
                  <FieldLabel htmlFor={`${id}-quota`}>
                    {t('Available allowance')} ({currencyLabel})
                  </FieldLabel>
                  <Input
                    id={`${id}-quota`}
                    type='number'
                    min='0'
                    step={tokensOnly ? 1 : 'any'}
                    required
                    {...register('amount')}
                  />
                  <FieldDescription>
                    {t(
                      'Shared across this member’s team API keys. Changing it does not move wallet funds.'
                    )}
                  </FieldDescription>
                </Field>
              )}
            </SideDrawerSection>
            {owner && member.role === 'admin' && (
              <SideDrawerSection>
                <h3 className='text-sm font-medium'>{t('Permissions')}</h3>
                {permissions.map(([bit, label]) => (
                  <SettingsSwitchField
                    key={bit}
                    label={label}
                    controlId={id + bit}
                    checked={!(restrictions & bit)}
                    onCheckedChange={(checked) =>
                      setValue(
                        'restrictions',
                        checked ? restrictions & ~bit : restrictions | bit,
                        { shouldDirty: true }
                      )
                    }
                  />
                ))}
              </SideDrawerSection>
            )}
            {stale && (
              <p role='alert' className='text-muted-foreground text-sm'>
                {t('This member changed. Refresh to see the current details.')}
              </p>
            )}
          </form>
          <SheetFooter className={sideDrawerFooterClassName()}>
            <SheetClose render={<Button variant='outline' disabled={busy} />}>
              {t('Close')}
            </SheetClose>
            {stale ? (
              <Button type='button' onClick={reload} disabled={busy}>
                {t('Refresh')}
              </Button>
            ) : (
              <Button form={id} type='submit' disabled={!isDirty || busy}>
                {t('Save changes')}
              </Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <SecureVerificationDialog {...verification.dialogProps} />
    </>
  )
}
