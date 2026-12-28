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
import {
  ShieldCheck,
  Code,
  Gauge,
  DollarSign,
  Users,
  HeartHandshake,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'
import { ProviderBadge } from '@/components/provider-badge'
import { IconBadge } from '@/components/ui/icon-badge'
import { cn } from '@/lib/utils'

interface FeaturesProps {
  className?: string
}

export function Features(_props: FeaturesProps) {
  const { t } = useTranslation()

  const features = [
    {
      id: 'fast',
      num: '01',
      title: t('Lightning Fast'),
      desc: t(
        'Optimized network architecture ensures millisecond response times'
      ),
      span: 'lg:col-span-2',
      visual: (
        <div className='mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3'>
          {['OpenAI', 'Claude', 'Gemini', 'DeepSeek', 'Qwen', 'Llama'].map(
            (name) => (
              <ProviderBadge
                key={name}
                label={name}
                iconKey={name === 'Llama' ? 'Meta' : name}
                iconSize={18}
                colorText={false}
                type='text'
                copyable={false}
                className='bg-secondary rounded-control justify-center px-1 py-2.5'
              />
            )
          )}
        </div>
      ),
    },
    {
      id: 'secure',
      num: '02',
      title: t('Secure & Reliable'),
      desc: t(
        'Enterprise-grade security with comprehensive permission management'
      ),
      visual: (
        <div className='mt-4 flex flex-1 items-center justify-center'>
          <IconBadge
            tone='success'
            size='lg'
            className='size-16 [&>svg]:size-8'
          >
            <ShieldCheck strokeWidth={1.5} />
          </IconBadge>
        </div>
      ),
    },
    {
      id: 'global',
      num: '03',
      title: t('Global Coverage'),
      desc: t('Multi-region deployment for stable global access'),
      visual: (
        <div className='mt-4 flex flex-col gap-2'>
          {[t('Load Balancing'), t('Rate Limiting'), t('Cost Tracking')].map(
            (step, i) => (
              <div key={step} className='flex items-center gap-2'>
                <span className='bg-secondary text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold'>
                  {i + 1}
                </span>
                <span className='text-muted-foreground text-xs'>{step}</span>
              </div>
            )
          )}
        </div>
      ),
    },
    {
      id: 'developer',
      num: '04',
      title: t('Developer Friendly'),
      desc: t('Compatible API routes for common AI application workflows'),
      span: 'lg:col-span-2',
      visual: (
        <div className='mt-4 flex flex-1 flex-wrap items-center gap-3'>
          <div className='flex flex-wrap gap-2'>
            {['API', 'SDK', 'CLI', 'Docs'].map((n) => (
              <div
                key={n}
                className='bg-secondary text-primary rounded-control flex size-11 items-center justify-center text-xs font-semibold'
              >
                {n}
              </div>
            ))}
          </div>
          <div className='text-muted-foreground flex items-center gap-1.5 text-xs'>
            <Code className='text-primary size-4 shrink-0' />
            {t('Multi-protocol Compatible')}
          </div>
        </div>
      ),
    },
  ]

  const additionalFeatures = [
    {
      icon: <Gauge className='size-5' strokeWidth={1.5} />,
      title: t('High Performance'),
      desc: t('Support for high concurrency with automatic load balancing'),
    },
    {
      icon: <DollarSign className='size-5' strokeWidth={1.5} />,
      title: t('Transparent Billing'),
      desc: t('Pay-as-you-go with real-time usage monitoring'),
    },
    {
      icon: <Users className='size-5' strokeWidth={1.5} />,
      title: t('Team Collaboration'),
      desc: t('Multi-user management with flexible permission allocation'),
    },
    {
      icon: <HeartHandshake className='size-5' strokeWidth={1.5} />,
      title: t('Open Source'),
      desc: t('Community driven, self-hosted, and extensible'),
    },
  ]

  return (
    <section className='rounded-hero bg-card shadow-panel relative z-10 px-5 py-8 md:p-10 xl:p-12'>
      <div className='mx-auto max-w-6xl'>
        <AnimateInView className='mb-6 max-w-lg md:mb-8'>
          <p className='text-primary mb-2 text-xs font-semibold tracking-widest uppercase'>
            {t('Core Features')}
          </p>
          <h2 className='text-2xl leading-tight font-bold tracking-tight md:text-3xl'>
            {t('Built for developers,')}
            <br />
            {t('designed for scale')}
          </h2>
        </AnimateInView>

        {/* Bento grid */}
        <ul className='grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3'>
          {features.map((f, i) => (
            <AnimateInView
              as='li'
              key={f.id}
              delay={i * 100}
              animation='scale-in'
              className={cn(
                'bg-muted flex min-w-0 flex-col rounded-tile p-4 md:p-5 lg:p-6',
                f.span
              )}
            >
              <div className='mb-2 flex items-center gap-2.5'>
                <span className='bg-tone-blue text-primary flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums'>
                  {f.num}
                </span>
                <h3 className='text-base font-semibold wrap-anywhere'>
                  {f.title}
                </h3>
              </div>
              <p className='text-muted-foreground text-sm leading-relaxed text-pretty'>
                {f.desc}
              </p>
              {f.visual}
            </AnimateInView>
          ))}
        </ul>

        {/* Additional features row */}
        <ul className='mt-8 grid grid-cols-2 gap-x-4 gap-y-6 md:mt-10 md:grid-cols-4 md:gap-6'>
          {additionalFeatures.map((f, i) => (
            <AnimateInView
              as='li'
              key={f.title}
              delay={i * 100}
              animation='fade-up'
              className='flex min-w-0 flex-col items-center text-center wrap-anywhere'
            >
              <IconBadge tone='primary' size='lg' className='mb-3'>
                {f.icon}
              </IconBadge>
              <h3 className='mb-1.5 text-sm font-semibold'>{f.title}</h3>
              <p className='text-muted-foreground max-w-[200px] text-xs leading-relaxed text-balance'>
                {f.desc}
              </p>
            </AnimateInView>
          ))}
        </ul>
      </div>
    </section>
  )
}
