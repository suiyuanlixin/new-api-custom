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
import { Link, useRouter, useSearch } from '@tanstack/react-router'
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { MobileSectionNavigation } from '@/components/mobile-section-navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

import { PrivacyPolicy } from './privacy-policy'
import { UserAgreement } from './user-agreement'

export function LegalPage() {
  const { t } = useTranslation()
  const router = useRouter()
  const current = useSearch({
    from: '/legal',
    select: (search) => search.document,
  })
  const compact = useMediaQuery('(max-width: 1023px)')
  const [open, setOpen] = useState(false)
  const entries = [
    { key: 'agreement', label: t('User Agreement'), icon: FileText },
    { key: 'privacy', label: t('Privacy Policy'), icon: ShieldCheck },
  ] as const
  const title =
    current === 'privacy' ? t('Privacy Policy') : t('User Agreement')
  const back = (
    <Button
      type='button'
      variant='ghost'
      size={compact ? 'icon-lg' : 'lg'}
      className={cn('rounded-tile', !compact && 'w-full justify-start')}
      onClick={() => {
        if (router.history.canGoBack()) router.history.back()
        else void router.navigate({ to: '/', replace: true })
      }}
      aria-label={t('Back')}
    >
      <ArrowLeft aria-hidden className='rtl:rotate-180' />
      {!compact && t('Back')}
    </Button>
  )
  const navigation = (
    <nav aria-label={t('Legal')} className='flex flex-col gap-1'>
      {entries.map(({ key, label, icon: Icon }) => (
        <Link
          key={key}
          to='/legal'
          search={{ document: key }}
          replace
          aria-current={current === key ? 'page' : undefined}
          onClick={() => setOpen(false)}
          className={cn(
            'rounded-tile focus-visible:ring-ring flex min-h-11 items-center gap-2.5 px-3 py-2 text-sm leading-6 font-medium wrap-anywhere transition-colors focus-visible:ring-2 focus-visible:outline-none',
            current === key
              ? 'bg-sidebar-accent text-sidebar-accent-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
          )}
        >
          <Icon aria-hidden className='size-4.5 shrink-0' />
          {label}
        </Link>
      ))}
    </nav>
  )
  return (
    <PublicLayout>
      <div className='grid min-w-0 grid-cols-1 items-start gap-3 md:gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]'>
        <aside className='flex min-w-0 flex-col gap-4 lg:sticky lg:top-24'>
          {compact ? (
            <MobileSectionNavigation
              title={t('Legal')}
              currentTitle={title}
              navigationLabel={t('Legal')}
              dialogTitle={t('Legal')}
              search={back}
              open={open}
              onOpenChange={setOpen}
            >
              {navigation}
            </MobileSectionNavigation>
          ) : (
            <>
              <Card data-card-hover='false' className='p-2'>
                {back}
              </Card>
              <Card data-card-hover='false' className='gap-2 p-3'>
                <h2 className='text-muted-foreground px-3 py-1.5 text-sm font-semibold'>
                  {t('Legal')}
                </h2>
                {navigation}
              </Card>
            </>
          )}
        </aside>
        <article
          key={current}
          data-page-motion='article'
          aria-labelledby='legal-title'
          className='rounded-business bg-card shadow-panel flex min-w-0 flex-col gap-5 p-4 wrap-anywhere md:p-6'
        >
          <h1
            id='legal-title'
            className='text-2xl font-semibold tracking-tight sm:text-3xl'
          >
            {title}
          </h1>
          {current === 'privacy' ? <PrivacyPolicy /> : <UserAgreement />}
        </article>
      </div>
    </PublicLayout>
  )
}
