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
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import type { PasskeyDomains } from '../../passkey/assertion'
import { PasskeyDomainSelector } from '../../passkey/components/passkey-domain-selector'
import type {
  SecureVerificationState,
  VerificationInput,
  VerificationMethod,
  VerificationRequirements,
} from '../types'

interface SecureVerificationDialogProps {
  state: SecureVerificationState
  passkeyDomains?: PasskeyDomains | null
  onVerify: (input?: VerificationInput) => void | Promise<void>
  onCancel: () => void
  onRetry: () => void
  onInputChange: (input: VerificationInput) => void
  finalFocus?: ComponentProps<typeof Dialog>['finalFocus']
  confirmation?: {
    details: ReactNode
    ready: boolean
    passwordLabel: string
    submitText: string
    destructive?: boolean
  }
}

const methodLabels: Record<VerificationMethod, string> = {
  '2fa': 'Authenticator code',
  passkey: 'Passkey',
  password: 'Password',
  oauth: 'Linked account',
  session: 'Login session',
}

function VerificationFields(props: {
  input: VerificationInput
  inputId: string
  busy: boolean
  canVerify: boolean
  acceptsBackupCode: boolean
  moveFocus: boolean
  passwordLabel?: string
  providers: VerificationRequirements['oauth_providers']
  passkeyDomains?: PasskeyDomains | null
  onInputChange: SecureVerificationDialogProps['onInputChange']
  onVerify: SecureVerificationDialogProps['onVerify']
}) {
  const { t } = useTranslation()
  const input = props.input
  switch (input.method) {
    case 'password':
      return (
        <Field>
          <FieldLabel htmlFor={props.inputId}>
            {props.passwordLabel ?? t('Password')}
          </FieldLabel>
          <Input
            id={props.inputId}
            type='password'
            autoComplete='current-password'
            autoFocus={props.moveFocus}
            disabled={props.busy}
            value={input.password}
            onChange={(event) =>
              props.onInputChange({
                method: 'password',
                password: event.target.value,
              })
            }
          />
        </Field>
      )
    case '2fa':
      return (
        <Field>
          <FieldLabel htmlFor={props.inputId}>
            {props.acceptsBackupCode
              ? t('Authenticator code or backup code')
              : t('Authenticator code')}
          </FieldLabel>
          <Input
            id={props.inputId}
            aria-describedby={`${props.inputId}-hint`}
            autoComplete='one-time-code'
            maxLength={props.acceptsBackupCode ? 9 : 6}
            autoFocus={props.moveFocus}
            disabled={props.busy}
            value={input.code}
            onChange={(event) =>
              props.onInputChange({ method: '2fa', code: event.target.value })
            }
          />
          <FieldDescription id={`${props.inputId}-hint`}>
            {props.acceptsBackupCode
              ? t(
                  'Enter the 6-digit authenticator code or an unused backup code.'
                )
              : t('Enter the 6-digit authenticator code.')}
          </FieldDescription>
        </Field>
      )
    case 'passkey':
      return (
        <div className='space-y-3'>
          <PasskeyDomainSelector
            domains={props.passkeyDomains}
            value={input.rpID}
            onChange={(rpID) =>
              props.onInputChange({ method: 'passkey', rpID })
            }
            disabled={props.busy}
          />
          <p className='text-muted-foreground flex items-center gap-2 text-sm'>
            <KeyRound className='size-5' />
            {t(
              'We will prompt your device to confirm using biometrics or your hardware key.'
            )}
          </p>
        </div>
      )
    case 'oauth':
      return (
        <div className='space-y-2'>
          <p className='text-muted-foreground text-sm'>
            {t('Continue with an account already linked to your profile.')}
          </p>
          <div className='flex flex-wrap gap-2'>
            {props.providers.map((provider) => (
              <Button
                key={provider.slug}
                type='button'
                disabled={!props.canVerify}
                onClick={() => {
                  if (!props.canVerify) return
                  void props.onVerify({
                    method: 'oauth',
                    provider: provider.slug,
                  })
                }}
              >
                {props.busy && input.provider === provider.slug && (
                  <Loader2 className='size-4 animate-spin' />
                )}
                {t('Continue with {{name}}', { name: provider.name })}
              </Button>
            ))}
          </div>
        </div>
      )
    default:
      return null
  }
}

export function SecureVerificationDialog(props: SecureVerificationDialogProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const state = props.state
  if (state.phase === 'idle') return null
  const ready =
    state.phase === 'ready' || state.phase === 'verifying' ? state : null
  const input = ready?.input
  const verifying = state.phase === 'verifying'
  const login = state.request.scope === 'auth.login'
  const acceptsBackupCode =
    state.request.scope !== '2fa.backup_codes.regenerate'
  const confirmation = props.confirmation
  let canVerify =
    state.phase === 'ready' && Boolean(input) && (confirmation?.ready ?? true)
  if (input?.method === 'password') {
    canVerify = canVerify && input.password.length > 0
  }
  if (input?.method === '2fa') {
    canVerify = canVerify && input.code.trim().length >= 6
  }
  // Linked-account verification starts from the provider button itself.
  const showSubmit = state.phase !== 'error' && input?.method !== 'oauth'
  const error = 'error' in state ? state.error : undefined
  const formId = `${inputId}-form`

  const selectMethod = (method: string) => {
    switch (method) {
      case '2fa':
        props.onInputChange({ method, code: '' })
        break
      case 'password':
        props.onInputChange({ method, password: '' })
        break
      case 'passkey':
        props.onInputChange({ method })
        break
      case 'oauth':
        props.onInputChange({
          method,
          provider: ready?.requirements.oauth_providers[0]?.slug ?? '',
        })
        break
    }
  }

  let methodFields: ReactNode
  if (ready && input) {
    const fields = (
      <VerificationFields
        input={input}
        inputId={inputId}
        busy={verifying}
        canVerify={canVerify}
        acceptsBackupCode={acceptsBackupCode}
        moveFocus={!confirmation}
        passwordLabel={confirmation?.passwordLabel}
        providers={ready.requirements.oauth_providers}
        passkeyDomains={props.passkeyDomains}
        onVerify={props.onVerify}
        onInputChange={props.onInputChange}
      />
    )
    methodFields =
      ready.requirements.methods.length > 1 ? (
        <Tabs value={input.method} onValueChange={selectMethod}>
          <TabsList className='h-auto max-w-full flex-wrap justify-start'>
            {ready.requirements.methods.map((option) => (
              <TabsTrigger
                key={option.method}
                value={option.method}
                disabled={!option.available || verifying}
              >
                {t(methodLabels[option.method])}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent key={input.method} value={input.method}>
            {fields}
          </TabsContent>
        </Tabs>
      ) : (
        fields
      )
  } else if (ready) {
    methodFields = (
      <div className='space-y-2 text-sm'>
        <p>{t('No verification method is available for this action.')}</p>
        {ready.requirements.methods.map(
          (option) =>
            option.reason && (
              <p className='text-muted-foreground' key={option.method}>
                {t(option.reason)}
              </p>
            )
        )}
      </div>
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onCancel()
      }}
      title={
        <>
          <ShieldCheck className='size-5' />
          {state.request.title ??
            (login ? t('Complete sign-in') : t('Security verification'))}
        </>
      }
      description={
        state.request.description ??
        (login
          ? t('Verify your identity to finish signing in.')
          : t('Confirm your identity before accessing this sensitive action.'))
      }
      contentClassName='sm:max-w-md'
      contentHeight='auto'
      finalFocus={props.finalFocus}
      titleClassName='flex items-center gap-2'
      footer={
        <>
          <Button type='button' variant='outline' onClick={props.onCancel}>
            {t('Cancel')}
          </Button>
          {state.phase === 'error' && (
            <Button type='button' onClick={props.onRetry}>
              {t('Retry')}
            </Button>
          )}
          {showSubmit && (
            <Button
              type='submit'
              form={formId}
              variant={confirmation?.destructive ? 'destructive' : 'default'}
              className={
                confirmation && 'h-auto min-h-9 py-2 whitespace-normal'
              }
              disabled={!canVerify}
            >
              {verifying && <Loader2 className='size-4 animate-spin' />}
              {confirmation?.submitText ?? t('Verify')}
            </Button>
          )}
        </>
      }
    >
      {state.phase === 'loading' && (
        <div role='status' className='flex items-center gap-2 py-4'>
          <Loader2 className='size-4 animate-spin' />
          {t('Loading verification methods...')}
        </div>
      )}
      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {t(error)}
        </p>
      )}
      {(confirmation || ready) && (
        <form
          id={formId}
          onSubmit={(event) => {
            event.preventDefault()
            if (canVerify) void props.onVerify()
          }}
          className='py-2'
        >
          <FieldGroup className='gap-4'>
            {confirmation?.details}
            {methodFields}
          </FieldGroup>
        </form>
      )}
    </Dialog>
  )
}
