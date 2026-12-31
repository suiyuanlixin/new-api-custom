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
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { SystemStatus } from '../types'

interface TermsFooterProps {
  variant?: 'sign-in' | 'sign-up'
  className?: string
  status?: SystemStatus | null
}

export function TermsFooter({
  variant = 'sign-in',
  className,
  status,
}: TermsFooterProps) {
  const { t } = useTranslation()
  const text =
    variant === 'sign-in'
      ? 'By clicking sign in, you agree to our'
      : 'By creating an account, you agree to our'

  if (!status?.user_agreement_enabled && !status?.privacy_policy_enabled) {
    return null
  }
  return (
    <p className={cn('text-muted-foreground text-center text-xs', className)}>
      {t(text)} <LegalLinks status={status} />
    </p>
  )
}

export function LegalLinks(props: Pick<TermsFooterProps, 'status'>) {
  const { t } = useTranslation()
  const agreement = props.status?.user_agreement_enabled
  const privacy = props.status?.privacy_policy_enabled
  return (
    <>
      {agreement && (
        <a
          href='/legal?document=agreement'
          target='_blank'
          rel='noopener noreferrer'
          className='auth-link text-primary font-medium'
        >
          {t('User Agreement')}
        </a>
      )}
      {agreement && privacy && ` ${t('and')} `}
      {privacy && (
        <a
          href='/legal?document=privacy'
          target='_blank'
          rel='noopener noreferrer'
          className='auth-link text-primary font-medium'
        >
          {t('Privacy Policy')}
        </a>
      )}
    </>
  )
}
