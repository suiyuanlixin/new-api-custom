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
        <Skeleton aria-hidden='true' className='h-11 w-full rounded-xl' />
      </>
    )
  } else {
    actions = (
      <>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <Badge
            variant='outline'
            className='bg-tone-blue text-primary h-auto max-w-full border-0 px-2.5 py-1 leading-5 whitespace-normal'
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
    <header aria-busy={props.loading || undefined} className='mb-3 md:mb-4'>
      <Card data-card-hover='false' className='rounded-hero gap-0 p-3 md:p-4'>
        <div className='grid min-w-0 items-center gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)] lg:gap-8'>
          <div className='min-w-0 space-y-2 px-1 md:px-2'>
            <h1 className='text-2xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-3xl'>
              {props.title ?? t('Model Square')}
            </h1>
            <p className='text-muted-foreground max-w-2xl text-sm leading-6 text-pretty'>
              {props.description ??
                t(
                  'Discover curated AI models, compare pricing and capabilities, and choose the right model for every scenario.'
                )}
            </p>
          </div>
          <div className='min-w-0 space-y-2'>{actions}</div>
        </div>
      </Card>
    </header>
  )
}
