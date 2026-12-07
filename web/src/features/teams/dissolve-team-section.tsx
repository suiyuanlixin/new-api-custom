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
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { toIntlLocale } from '@/i18n/languages'
import { formatQuotaWithCurrency } from '@/lib/currency'
import { useAuthStore } from '@/stores/auth-store'

import { useTeamAction, type Team } from './api'

export function DissolveTeamSection(props: { team: Team; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const nameId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const uid = useAuthStore((s) => s.auth.user?.id)
  const cache = useQueryClient()
  // Revalidate on entry to the chooser, not while the dissolved workspace is open.
  const action = useTeamAction({ refetchOnSuccess: false })
  const verification = useSecureVerification()
  const [snapshot, setSnapshot] = useState<Pick<
    Team,
    'name' | 'balance'
  > | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const verifying = verification.dialogProps.state.phase === 'verifying'

  async function begin() {
    const { id, name, balance } = props.team
    const operation = {
      team_id: id,
      action: 'dissolve',
      confirmed_name: name,
      confirmed_balance: balance,
    }
    setSnapshot({ name, balance })
    setConfirmation('')
    const proof = await verification.requestVerification({
      scope: 'team.operation',
      context: operation,
      title: t('Dissolve team'),
      description: t(
        'This cannot be undone. Team API keys and invitations will stop working.'
      ),
    })
    setSnapshot(null)
    if (!proof) return
    try {
      await action.mutateAsync({
        path: `/${id}/owner-actions`,
        data: operation,
        proof: proof.proof_token,
      })
    } catch {
      // A conflicting balance or name requires a fresh snapshot and proof.
      void cache.invalidateQueries({
        queryKey: ['teams', uid, `/${id}/view/overview`],
      })
      return
    }
    toast.success(
      balance > 0
        ? t(
            'Team dissolved. The remaining balance was transferred to your personal wallet.'
          )
        : t('Team dissolved.')
    )
    props.onDone()
  }

  return (
    <Card
      data-card-hover='false'
      className='sm:flex-row sm:items-center sm:justify-between'
    >
      <CardHeader className='min-w-0'>
        <CardTitle>{t('Dissolve team')}</CardTitle>
        <CardDescription>
          {t(
            'Permanently close this workspace and return its remaining balance to your personal wallet.'
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className='sm:shrink-0'>
        <Button
          ref={buttonRef}
          type='button'
          variant='destructive'
          className='w-full sm:w-auto'
          disabled={action.isPending}
          onClick={() => void begin()}
        >
          {t('Dissolve team')}
        </Button>
      </CardContent>
      {snapshot && (
        <SecureVerificationDialog
          {...verification.dialogProps}
          finalFocus={buttonRef}
          confirmation={{
            ready: confirmation === snapshot.name,
            passwordLabel: t('Owner’s account password'),
            submitText:
              snapshot.balance > 0
                ? t('Transfer balance and dissolve team')
                : t('Dissolve team'),
            destructive: true,
            details: (
              <>
                <div className='bg-muted/50 space-y-1 rounded-md p-3 text-sm'>
                  {snapshot.balance > 0 ? (
                    <dl className='grid gap-1'>
                      <dt className='text-muted-foreground'>
                        {t('Transfer to your personal wallet')}
                      </dt>
                      <dd className='text-base font-semibold [overflow-wrap:anywhere] tabular-nums'>
                        {formatQuotaWithCurrency(snapshot.balance, {
                          t,
                          locale: toIntlLocale(
                            i18n.resolvedLanguage || i18n.language
                          ),
                          digitsLarge: 8,
                          digitsSmall: 8,
                          abbreviate: false,
                        })}
                      </dd>
                    </dl>
                  ) : (
                    <p>{t('This team has no balance to transfer.')}</p>
                  )}
                </div>
                <Field>
                  <FieldLabel htmlFor={nameId}>
                    {t('Type the full team name to confirm')}
                  </FieldLabel>
                  <FieldDescription
                    id={`${nameId}-hint`}
                    className='[overflow-wrap:anywhere]'
                  >
                    {snapshot.name}
                  </FieldDescription>
                  <Input
                    id={nameId}
                    aria-describedby={`${nameId}-hint`}
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                    disabled={verifying}
                    autoComplete='off'
                    autoFocus
                  />
                </Field>
              </>
            ),
          }}
        />
      )}
    </Card>
  )
}
