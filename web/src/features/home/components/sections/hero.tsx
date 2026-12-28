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
import { ArrowRight, BookOpen, Ellipsis } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'
import { getLobeIcon } from '@/lib/lobe-icon'

import { HeroTerminalDemo } from '../hero-terminal-demo'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const docsUrl = (status?.docs_link as string | undefined) || '/docs'

  const docsLink = docsUrl.startsWith('http') ? (
    <a href={docsUrl} target='_blank' rel='noopener noreferrer' />
  ) : (
    <Link to={docsUrl} />
  )

  return (
    <section className='rounded-hero bg-card shadow-panel relative overflow-hidden px-5 py-8 md:p-10 xl:p-12'>
      <div
        aria-hidden
        className='from-tone-blue/60 pointer-events-none absolute inset-0 bg-linear-to-bl via-transparent to-transparent'
      />
      <div className='relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 lg:grid-cols-2 xl:gap-10'>
        {/* Left Column: Title, description, action buttons and application support */}
        <div className='@container flex min-w-0 flex-col items-start text-left'>
          {/* Top Pill Badge */}
          <div
            className='landing-animate-fade-up bg-tone-blue text-primary mb-4 inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-balance opacity-0 md:mb-5'
            style={{ animationDelay: '0ms' }}
          >
            <span className='relative flex size-1.5 shrink-0'>
              <span className='bg-primary absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping' />
              <span className='bg-primary relative inline-flex size-1.5 rounded-full' />
            </span>
            <span>{t('AI Application Infrastructure Foundation')}</span>
          </div>

          <h1
            className='landing-animate-fade-up text-[clamp(1.5rem,8.9cqw,3rem)] leading-[1.16] font-bold tracking-tight text-balance wrap-anywhere'
            style={{ animationDelay: '60ms' }}
          >
            {t('Unified API Gateway for')}
            <span className='text-primary block'>
              {t('Vast Range of AI Models')}
            </span>
          </h1>
          <p
            className='landing-animate-fade-up text-muted-foreground mt-4 max-w-[28em] text-[15px] leading-relaxed text-pretty opacity-0 md:mt-5 md:text-base'
            style={{ animationDelay: '120ms' }}
          >
            {t(
              'Access a vast selection of models via a standard, unified API protocol. Power AI applications, manage digital assets, and connect the Future.'
            )}
          </p>

          <div
            className='landing-animate-fade-up mt-6 flex w-full flex-wrap items-center gap-2 opacity-0 sm:gap-3 md:mt-7'
            style={{ animationDelay: '180ms' }}
          >
            <Button
              className='group h-11 grow px-2.5 transition-colors sm:grow-0 sm:px-4'
              render={
                <Link to={props.isAuthenticated ? '/dashboard' : '/sign-up'} />
              }
            >
              {props.isAuthenticated ? t('Go to Dashboard') : t('Get Started')}
              <ArrowRight className='size-4 transition-transform motion-safe:group-hover:translate-x-0.5 sm:ml-1' />
            </Button>
            {!props.isAuthenticated && (
              <Button
                variant='outline'
                className='h-11 grow px-2.5 transition-colors sm:grow-0 sm:px-4'
                render={<Link to='/pricing' />}
              >
                {t('View Pricing')}
              </Button>
            )}
            <Button
              variant='outline'
              className='h-11 grow px-2.5 transition-colors sm:grow-0 sm:px-4'
              render={docsLink}
            >
              <BookOpen className='text-muted-foreground size-4' />
              {t('Docs')}
            </Button>
          </div>

          <div
            className='landing-animate-fade-up mt-6 w-full max-w-xl opacity-0 md:mt-8'
            style={{ animationDelay: '240ms' }}
          >
            <div className='mb-3 flex flex-col gap-1'>
              <span className='text-foreground text-xs font-semibold tracking-wide'>
                {t('Supported Applications')}
              </span>
              <p className='text-muted-foreground text-xs leading-relaxed text-pretty'>
                {t(
                  'Supports one-click configuration and perfectly adapts to NewAPI multi-protocol configuration.'
                )}
              </p>
            </div>
            <div className='flex flex-wrap items-center gap-2 sm:gap-3'>
              {/* Cherry Studio */}
              <a
                href='https://cherry-ai.com'
                target='_blank'
                rel='noopener noreferrer'
                className='bg-muted hover:bg-accent focus-visible:ring-ring rounded-control flex min-h-11 items-center gap-1.5 px-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 sm:gap-2 sm:px-3'
              >
                <span aria-hidden className='flex shrink-0'>
                  {getLobeIcon('CherryStudio.Color', 22)}
                </span>
                <span>Cherry Studio</span>
              </a>

              {/* CC Switch */}
              <a
                href='https://ccswitch.io'
                target='_blank'
                rel='noopener noreferrer'
                className='bg-muted hover:bg-accent focus-visible:ring-ring rounded-control flex min-h-11 items-center gap-1.5 px-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 sm:gap-2 sm:px-3'
              >
                <Avatar size='sm' className='after:hidden' aria-hidden>
                  <AvatarImage
                    src='https://ccswitch.io/favicon.png'
                    alt=''
                    className='rounded-md object-contain'
                  />
                  <AvatarFallback className='bg-tone-blue text-primary rounded-md font-semibold group-data-[size=sm]/avatar:text-[10px]'>
                    CC
                  </AvatarFallback>
                </Avatar>
                <span>CC Switch</span>
              </a>

              <div className='text-muted-foreground flex items-center gap-1 text-xs'>
                <Ellipsis className='hidden size-4 sm:block' aria-hidden />
                <span>{t('More Apps')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Hero Terminal API Demo */}
        <div
          className='landing-animate-fade-up flex w-full min-w-0 justify-center opacity-0'
          style={{ animationDelay: '320ms' }}
        >
          <HeroTerminalDemo />
        </div>
      </div>
    </section>
  )
}
