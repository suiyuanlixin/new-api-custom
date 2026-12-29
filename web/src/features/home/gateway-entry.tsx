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

export type Destinations = {
  signedIn: boolean
  register: boolean
  console: boolean
  pricing: boolean
  status: boolean
  docs?: string
}

function EntryActions({
  destinations,
  intro,
}: {
  destinations: Destinations
  intro: boolean
}) {
  const { t } = useTranslation()
  let path: '/sign-up' | '/sign-in' | '/dashboard' = '/sign-up'
  let action = t('Start building')
  if (destinations.signedIn) {
    path = '/dashboard'
    action = t('Go to console')
  } else if (!destinations.register) {
    path = '/sign-in'
    action = t('Sign in')
  }
  return (
    <div className='home-actions'>
      {(!destinations.signedIn || destinations.console) && (
        <Button size='lg' role='link' render={<Link to={path} />}>
          {action}
          <ArrowRight aria-hidden />
        </Button>
      )}
      {intro && destinations.pricing && (
        <Button
          size='lg'
          variant='outline'
          role='link'
          render={<Link to='/pricing' />}
        >
          {t('See models')}
        </Button>
      )}
      {destinations.docs && (
        <Button
          size='lg'
          aria-label={t('Read the docs')}
          variant={intro ? 'ghost' : 'outline'}
          role='link'
          render={
            /^https?:\/\//i.test(destinations.docs) ? (
              <a
                href={destinations.docs}
                target='_blank'
                rel='noopener noreferrer'
              />
            ) : (
              <Link to={destinations.docs} />
            )
          }
        >
          <BookOpen aria-hidden />
          <span className='hidden sm:inline [@media(max-height:719px)]:hidden'>
            {t('Read the docs')}
          </span>
          <span className='sm:hidden [@media(max-height:719px)]:inline'>
            {t('Docs')}
          </span>
        </Button>
      )}
    </div>
  )
}

function Endpoint({ url }: { url: string }) {
  const { t } = useTranslation()
  return (
    <dl className='home-endpoint'>
      <dt className='text-muted-foreground text-xs font-medium'>
        {t('API Base URL')}
      </dt>
      <dd className='home-inset flex min-w-0 items-center gap-3 py-2 ps-4 pe-2'>
        <code dir='ltr' className='min-w-0 flex-1 text-sm wrap-anywhere'>
          {url}
        </code>
        <CopyButton
          value={url}
          size='icon-lg'
          variant='ghost'
          tooltip={t('Copy to clipboard')}
        />
      </dd>
    </dl>
  )
}

export function GatewayEntry(props: {
  endpoint: string
  destinations: Destinations
  intro: boolean
}) {
  return (
    <>
      <Endpoint url={props.endpoint} />
      <EntryActions destinations={props.destinations} intro={props.intro} />
    </>
  )
}
