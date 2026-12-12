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
import { Link } from '@tanstack/react-router'
import { ArrowRight, BookOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'

export function Hero(props: { isAuthenticated: boolean }) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const { systemName } = useSystemConfig()
  const address = status?.configured_server_address ?? status?.server_address
  const endpoint =
    typeof address === 'string' && address.trim()
      ? address
      : window.location.origin
  const docs = typeof status?.docs_link === 'string' && status.docs_link.trim()

  return (
    <section className='page-gutter mx-auto flex w-full max-w-7xl items-end pt-(--page-top) pb-8 sm:pb-14 md:pb-18'>
      <div className='flex w-full min-w-0 flex-col items-start sm:pt-7'>
        <p className='text-muted-foreground border-rule mb-4 border-b pb-2 text-sm font-medium'>
          {t('AI Application Infrastructure Foundation')}
        </p>
        <h1 className='max-w-full text-5xl leading-[1.04] font-medium wrap-anywhere sm:text-7xl lg:text-8xl'>
          {systemName}
        </h1>
        <p className='text-muted-foreground mt-4 max-w-prose text-base leading-relaxed text-pretty sm:text-xl'>
          {t('Unified API Gateway for')} {t('Vast Range of AI Models')}
        </p>
        <dl className='border-rule mt-6 grid w-fit max-w-full min-w-0 gap-1 border-y py-2.5'>
          <dt className='text-muted-foreground text-xs'>{t('API Base URL')}</dt>
          <dd className='flex min-w-0 items-center gap-2 text-sm'>
            <code className='min-w-0 wrap-anywhere'>{endpoint}</code>
            <CopyButton value={endpoint} tooltip={t('Copy to clipboard')} />
          </dd>
        </dl>
        <div className='mt-7 flex flex-wrap items-center gap-2.5'>
          <Button
            shape='entry'
            size='lg'
            role='link'
            className='min-h-11 px-5'
            render={
              <Link to={props.isAuthenticated ? '/dashboard' : '/sign-up'} />
            }
          >
            {props.isAuthenticated ? t('Go to Dashboard') : t('Get Started')}{' '}
            <ArrowRight aria-hidden='true' />
          </Button>
          <Button
            size='lg'
            variant='outline'
            role='link'
            className='h-11 px-5'
            render={<Link to='/pricing' />}
          >
            {t('View Pricing')}
          </Button>
          <Button
            size='lg'
            variant='ghost'
            role='link'
            className='h-11'
            render={
              docs && /^https?:\/\//i.test(docs) ? (
                <a href={docs} target='_blank' rel='noopener noreferrer' />
              ) : (
                <Link
                  to={
                    docs && docs.startsWith('/') && !docs.startsWith('//')
                      ? docs
                      : '/docs'
                  }
                />
              )
            }
          >
            <BookOpen aria-hidden='true' />
            {t('Docs')}
          </Button>
        </div>
      </div>
    </section>
  )
}
