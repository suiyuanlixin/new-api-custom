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
  const address =
    typeof status?.server_address === 'string' && status.server_address.trim()
  const endpoint =
    (address || window.location.origin).replace(/\/+$/, '') + '/v1'
  const docs = typeof status?.docs_link === 'string' && status.docs_link.trim()

  return (
    <section className='mx-auto flex min-h-[88svh] w-full max-w-7xl items-end px-6 pt-32 pb-16 sm:px-12 md:pb-24 lg:px-20'>
      <div className='w-full max-w-3xl'>
        <p className='text-muted-foreground mb-4 flex items-center gap-3 font-mono text-xs'>
          <span aria-hidden='true' className='bg-foreground h-px w-8' />
          {t('AI Application Infrastructure Foundation')}
        </p>
        <h1 className='text-6xl leading-none font-medium break-words sm:text-8xl lg:text-9xl'>
          {systemName}
        </h1>
        <p className='text-foreground/80 mt-5 max-w-prose text-lg leading-relaxed sm:text-xl'>
          {t('Unified API Gateway for')} {t('Vast Range of AI Models')}
        </p>
        <div className='border-border mt-8 flex w-fit max-w-full items-center gap-3 border-y py-2 font-mono text-sm'>
          <span className='text-muted-foreground hidden text-xs sm:inline'>
            {t('API Base URL')}
          </span>
          <code className='min-w-0 wrap-anywhere'>{endpoint}</code>
          <CopyButton value={endpoint} tooltip={t('Copy to clipboard')} />
        </div>
        <div className='mt-7 flex flex-wrap items-center gap-2.5'>
          <Button
            size='lg'
            className='h-11 px-5'
            render={
              <Link to={props.isAuthenticated ? '/dashboard' : '/sign-up'} />
            }
          >
            {props.isAuthenticated ? t('Go to Dashboard') : t('Get Started')}{' '}
            <ArrowRight />
          </Button>
          <Button
            size='lg'
            variant='outline'
            className='h-11 px-5'
            render={<Link to='/pricing' />}
          >
            {t('View Pricing')}
          </Button>
          <Button
            size='lg'
            variant='ghost'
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
            <BookOpen />
            {t('Docs')}
          </Button>
        </div>
      </div>
    </section>
  )
}
