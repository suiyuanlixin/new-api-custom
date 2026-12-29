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
import { AlertTriangle, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { FadeIn } from '@/components/page-transition'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { cn } from '@/lib/utils'

interface ErrorStateProps {
  icon?: LucideIcon
  title?: string
  description?: string
  onRetry?: () => void
  retrying?: boolean
  action?: ReactNode
  className?: string
  /** Page errors have a single document heading; inline errors stay compact. */
  page?: boolean
  statusCode?: number
}

export function ErrorState(props: ErrorStateProps) {
  const { t } = useTranslation()
  const Icon = props.icon ?? AlertTriangle

  return (
    <FadeIn>
      <Empty
        className={cn(
          props.page
            ? 'px-4 md:px-6 min-h-svh py-10'
            : 'min-h-48 py-6 sm:min-h-60 sm:py-8',
          props.className
        )}
      >
        <EmptyHeader role='alert'>
          <EmptyMedia variant='icon'>
            <Icon aria-hidden='true' className='text-destructive size-4' />
          </EmptyMedia>
          {props.statusCode !== undefined && (
            <p className='text-muted-foreground text-sm tabular-nums'>
              {props.statusCode}
            </p>
          )}
          {props.page ? (
            <h1 className='text-2xl font-semibold tracking-tight'>
              {props.title ?? t('Oops! Something went wrong')}
            </h1>
          ) : (
            <EmptyTitle>
              {props.title ?? t('Oops! Something went wrong')}
            </EmptyTitle>
          )}
          {props.description != null && (
            <EmptyDescription>{props.description}</EmptyDescription>
          )}
        </EmptyHeader>
        {(props.onRetry || props.action != null) && (
          <EmptyContent className='flex-row flex-wrap justify-center'>
            {props.onRetry != null && (
              <Button
                variant='outline'
                size='sm'
                onClick={props.onRetry}
                disabled={props.retrying}
              >
                {t('Retry')}
              </Button>
            )}
            {props.action}
          </EmptyContent>
        )}
      </Empty>
    </FadeIn>
  )
}
