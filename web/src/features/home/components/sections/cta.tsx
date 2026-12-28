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
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'
import { Button } from '@/components/ui/button'

interface CTAProps {
  className?: string
  isAuthenticated?: boolean
}

export function CTA(props: CTAProps) {
  const { t } = useTranslation()

  if (props.isAuthenticated) {
    return null
  }

  return (
    <section className='rounded-hero bg-card shadow-panel relative z-10 px-5 py-8 md:p-10 xl:p-12'>
      <AnimateInView
        className='mx-auto max-w-2xl text-center'
        animation='scale-in'
      >
        <h2 className='text-2xl leading-tight font-bold tracking-tight text-balance md:text-4xl'>
          {t('Ready to simplify')}
          <br />
          <span className='text-primary'>{t('your AI integration?')}</span>
        </h2>
        <p className='text-muted-foreground mx-auto mt-4 max-w-lg text-sm leading-relaxed text-balance md:text-base'>
          {t(
            'Deploy your own gateway and start routing requests through your configured upstream services.'
          )}
        </p>
        <div className='mt-6 flex flex-wrap items-center justify-center gap-2 sm:gap-3 md:mt-7'>
          <Button
            className='group h-11 px-2.5 sm:px-4'
            render={<Link to='/sign-up' />}
          >
            {t('Get Started')}
            <ArrowRight className='size-4 transition-transform motion-safe:group-hover:translate-x-0.5 sm:ml-1' />
          </Button>
          <Button
            variant='outline'
            className='h-11 px-2.5 sm:px-4'
            render={<Link to='/pricing' />}
          >
            {t('View Pricing')}
          </Button>
        </div>
      </AnimateInView>
    </section>
  )
}
