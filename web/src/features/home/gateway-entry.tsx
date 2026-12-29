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
import { ArrowUpRight, BookOpen, Terminal } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { Button } from '@/components/ui/button'
import { WorkspaceLink } from '@/features/teams/workspace-link'
import { buildCurlCommand, normalizeEndpoint } from '@/lib/chat-example'

export type Destinations = {
  signedIn: boolean
  register: boolean
  console: boolean
  pricing: boolean
  status: boolean
  docs?: string
}

export function GatewayEntry({
  endpoint,
  destinations,
  model,
}: {
  endpoint: string
  destinations: Destinations
  model?: string
}) {
  const { t } = useTranslation()
  const command = model
    ? buildCurlCommand({ endpoint: normalizeEndpoint(endpoint), model })
    : undefined
  let action = destinations.register ? t('Start building') : t('Sign in')
  let link = <Link to={destinations.register ? '/sign-up' : '/sign-in'} />
  if (destinations.signedIn) {
    action = model ? t('Create API key') : t('Go to console')
    link = model ? <WorkspaceLink to='/keys' /> : <Link to='/dashboard' />
  }
  return (
    <>
      {command && (
        <div className='home-terminal'>
          <div className='flex items-center justify-between gap-3'>
            <span className='flex items-center gap-2 font-medium'>
              <Terminal aria-hidden size={18} /> cURL
            </span>
            <CopyButton
              value={command}
              size='default'
              variant='ghost'
              tooltip={t('Copy cURL')}
            >
              <span>{t('Copy cURL')}</span>
            </CopyButton>
          </div>
          <pre dir='ltr'>
            <code>{command}</code>
          </pre>
          <p>
            {t('Replace $API_KEY and choose a model available on your site.')}
          </p>
        </div>
      )}
      <div className='home-actions'>
        {(!destinations.signedIn || destinations.console) && (
          <Button role='link' size='lg' render={link}>
            {action}
            <ArrowUpRight aria-hidden />
          </Button>
        )}
        {destinations.docs && (
          <Button
            role='link'
            size='lg'
            variant='secondary'
            aria-label={t('Read the docs')}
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
            <span className='hidden sm:inline'>{t('Read the docs')}</span>
            <span className='sm:hidden'>{t('Docs')}</span>
          </Button>
        )}
      </div>
      <dl className='home-endpoint'>
        <dt>
          <span className='sr-only'>{t('API Base URL')}</span>
          <span aria-hidden='true'>API</span>
        </dt>
        <dd>
          <code dir='ltr'>{endpoint}</code>
          <CopyButton
            value={endpoint}
            size='icon-lg'
            variant='ghost'
            tooltip={t('Copy to clipboard')}
          />
        </dd>
      </dl>
    </>
  )
}
