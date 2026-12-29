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
    <section className='bg-card rounded-hero shadow-panel relative isolate mx-auto flex w-full max-w-7xl items-center justify-center overflow-hidden px-5 py-8 sm:px-10 sm:py-12 [@media(max-height:720px)]:py-5'>
      <div
        aria-hidden
        className='pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_12%_12%,var(--tone-blue),transparent_62%),radial-gradient(ellipse_at_88%_88%,var(--tone-violet),transparent_62%)]'
      />
      <div className='flex w-full max-w-3xl min-w-0 flex-col items-center text-center'>
        <p className='bg-card/80 text-primary rounded-control mb-5 px-4 py-2 text-sm font-medium [@media(max-height:720px)]:mb-3'>
          {t('AI Application Infrastructure Foundation')}
        </p>
        <h1 className='max-w-full text-5xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-7xl lg:text-8xl'>
          {systemName}
        </h1>
        <p className='text-muted-foreground mt-3 max-w-prose text-base leading-relaxed text-balance sm:text-xl'>
          {t('Unified API Gateway for')} {t('Vast Range of AI Models')}
        </p>
        <dl className='bg-card/90 rounded-panel shadow-panel mt-8 grid w-full max-w-md min-w-0 gap-1 p-2.5 text-start md:p-3 [@media(max-height:720px)]:mt-4'>
          <dt className='text-muted-foreground px-2 pt-1 text-xs'>
            {t('API Base URL')}
          </dt>
          <dd className='bg-muted rounded-tile flex min-w-0 items-center justify-between gap-2 p-2 ps-3 text-sm'>
            <code className='min-w-0 wrap-anywhere'>{endpoint}</code>
            <CopyButton value={endpoint} tooltip={t('Copy to clipboard')} />
          </dd>
        </dl>
        <div className='mt-6 flex w-full max-w-md flex-wrap items-center justify-center gap-2.5'>
          <Button
            size='lg'
            role='link'
            className='rounded-tile h-11 px-5 max-sm:w-full'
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
            className='rounded-tile h-11 px-5'
            render={<Link to='/pricing' />}
          >
            {t('View Pricing')}
          </Button>
          <Button
            size='lg'
            variant='ghost'
            role='link'
            className='rounded-tile h-11'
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
