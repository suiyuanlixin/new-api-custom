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
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

import { SearchBar } from './search-bar'

type PricingHeaderProps = {
  title?: string
  description?: string
  action?: ReactNode
} & (
  | { children: ReactNode; loading?: false }
  | { loading: true }
  | {
      loading?: false
      count: number
      searchInput: string
      onSearchChange: (value: string) => void
      onClearSearch: () => void
    }
)

export function PricingHeader(props: PricingHeaderProps) {
  const { t } = useTranslation()
  let actions: ReactNode
  if ('children' in props) {
    actions = props.children
  } else if (props.loading) {
    actions = (
      <>
        <Skeleton aria-hidden='true' className='h-7.5 w-56 max-w-full' />
        <Skeleton aria-hidden='true' className='rounded-control h-11 w-full' />
      </>
    )
  } else {
    actions = (
      <>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <Badge
            variant='outline'
            className='bg-muted/40 text-muted-foreground h-auto max-w-full px-2.5 py-1 leading-5 whitespace-normal'
          >
            {t('This site currently has {{count}} models enabled', {
              count: props.count,
            })}
          </Badge>
          {props.action}
        </div>
        <SearchBar
          value={props.searchInput}
          onChange={props.onSearchChange}
          onClear={props.onClearSearch}
          placeholder={t('Search model name, provider, endpoint, or tag...')}
        />
      </>
    )
  }
  return (
    <header aria-busy={props.loading || undefined} className='mb-4'>
      <Card
        data-card-hover='false'
        className='editorial-masthead border-b-rule gap-0 border-b py-4 sm:py-5'
      >
        <div
          className={cn(
            'grid min-w-0 items-center gap-5 lg:gap-8',
            actions != null &&
              'lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)]'
          )}
        >
          <div className='min-w-0 space-y-3'>
            <h1 className='page-title text-3xl sm:text-4xl'>
              {props.title ?? t('Model Square')}
            </h1>
            <p className='text-muted-foreground max-w-2xl text-sm leading-7 text-pretty'>
              {props.description ??
                t(
                  'Discover curated AI models, compare pricing and capabilities, and choose the right model for every scenario.'
                )}
            </p>
          </div>
          {actions != null && (
            <div className='min-w-0 space-y-3'>{actions}</div>
          )}
        </div>
      </Card>
    </header>
  )
}
