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

import { ErrorState } from '@/components/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface PanelWrapperProps {
  title: ReactNode
  description?: ReactNode
  loading?: boolean
  empty?: boolean
  error?: boolean
  onRetry?: () => void
  emptyMessage?: string
  height?: string
  className?: string
  contentClassName?: string
  contentLabel?: string
  headerActions?: ReactNode
  children?: ReactNode
}

function PanelHeader(props: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  const heading = (
    <div className='flex min-w-0 flex-col gap-1'>
      <div className='text-sm font-semibold'>{props.title}</div>
      {props.description != null && (
        <div className='text-muted-foreground text-xs'>{props.description}</div>
      )}
    </div>
  )

  return (
    <div className='px-4 pt-4 pb-3 sm:px-5 sm:pt-5'>
      {props.actions != null ? (
        <div className='flex flex-wrap items-center justify-between gap-2'>
          {heading}
          {props.actions}
        </div>
      ) : (
        heading
      )}
    </div>
  )
}

export function PanelWrapper(props: PanelWrapperProps) {
  const { t } = useTranslation()
  const resolvedEmptyMessage = props.emptyMessage ?? t('No data available')
  let content = props.children
  if (props.loading) {
    content = <Skeleton className='rounded-tile size-full' />
  } else if (props.error) {
    content = (
      <ErrorState
        title={t('Failed to load')}
        className='bg-muted rounded-tile min-h-40'
        onRetry={props.onRetry}
      />
    )
  } else if (props.empty) {
    content = (
      <div className='text-muted-foreground bg-muted rounded-tile flex size-full items-center justify-center p-4 text-center text-sm'>
        {resolvedEmptyMessage}
      </div>
    )
  }

  return (
    <div
      className={cn(
        'bg-card rounded-panel shadow-panel overflow-hidden',
        props.className
      )}
    >
      <PanelHeader
        title={props.title}
        description={props.description}
        actions={props.headerActions}
      />
      <div
        role={props.contentLabel ? 'region' : undefined}
        aria-label={props.contentLabel}
        aria-busy={Boolean(props.loading)}
        className={cn(props.height, props.contentClassName ?? 'p-4 sm:p-5')}
      >
        {content}
      </div>
    </div>
  )
}
