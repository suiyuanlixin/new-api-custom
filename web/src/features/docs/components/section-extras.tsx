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
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useSystemConfig } from '@/hooks/use-system-config'
import { DEFAULT_SYSTEM_NAME } from '@/lib/constants'

import type { DocumentationSection } from '../lib/content'
import type { DocsPage } from '../lib/search'
import { EndpointValue } from './section'

export function SectionExtras(props: {
  section: DocumentationSection
  pageId: DocsPage
  serverUrl: string
}) {
  const { t } = useTranslation()
  const { systemName } = useSystemConfig()
  const extra = props.section.extra
  if (extra === 'guides') {
    return (
      <div className='flex flex-wrap gap-2'>
        <Button
          variant='outline'
          render={<Link to='/docs' search={{ page: 'chatgpt' }} />}
        >
          {t('ChatGPT setup')}
        </Button>
        <Button
          variant='outline'
          render={<Link to='/docs' search={{ page: 'claude-code' }} />}
        >
          {t('Claude Code setup')}
        </Button>
        <Button
          variant='outline'
          render={<Link to='/docs' search={{ page: 'agents' }} />}
        >
          {t('Agent setup')}
        </Button>
      </div>
    )
  }
  if (extra === 'management-auth') {
    return (
      <>
        <EndpointValue
          label={t('Management API base URL')}
          value={`${props.serverUrl}/api`}
        />
        <Button variant='outline' render={<Link to='/security' />}>
          {t('Access tokens')}
        </Button>
      </>
    )
  }
  if (extra === 'prepare') {
    return (
      <div className='flex flex-wrap gap-2'>
        <Button
          variant='outline'
          render={
            <a
              href='https://ccswitch.io/zh/docs?section=getting-started'
              target='_blank'
              rel='noopener noreferrer'
            />
          }
        >
          {t('CC Switch documentation')}
          <ArrowUpRight aria-hidden='true' />
        </Button>
        <Button variant='outline' render={<Link to='/keys' />}>
          {t('API Keys')}
        </Button>
        <Button variant='outline' render={<Link to='/pricing' />}>
          {t('Model Square')}
        </Button>
      </div>
    )
  }
  if (extra === 'provider') {
    return (
      <>
        <EndpointValue
          label={t('Provider name')}
          value={systemName.trim() || DEFAULT_SYSTEM_NAME}
        />
        <EndpointValue
          label={t('API URL')}
          value={props.serverUrl + (props.pageId === 'chatgpt' ? '/v1' : '')}
        />
      </>
    )
  }
  if (extra === 'protocol') {
    return (
      <>
        <EndpointValue
          label={t('OpenAI-compatible base URL')}
          value={`${props.serverUrl}/v1`}
        />
        <EndpointValue
          label={t('Anthropic-compatible server URL')}
          value={props.serverUrl}
        />
      </>
    )
  }
  if (extra === 'troubleshoot') {
    return (
      <Button
        variant='outline'
        render={<Link to='/docs' search={{ page: 'errors' }} />}
      >
        {t('Error explanations')}
      </Button>
    )
  }
  return null
}
