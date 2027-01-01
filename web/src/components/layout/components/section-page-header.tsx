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

import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export type SectionPageHeaderProps = {
  variant?: 'default' | 'hero'
  title: ReactNode
  /** Dialog and sheet titles already provide a labelled heading. */
  titleAsChild?: boolean
  actions?: ReactNode
  description?: ReactNode
  breadcrumb?: ReactNode
  sticky?: boolean
  stackActionsOnMobile?: boolean
}

export function SectionPageHeader(props: SectionPageHeaderProps) {
  if (props.variant === 'hero') {
    return (
      <section data-slot='page-header' className='min-w-0'>
        <Card
          data-card-hover='false'
          className='rounded-hero gap-4 p-4 md:p-6 lg:flex-row lg:items-center lg:justify-between'
        >
          <div className='min-w-0 space-y-2'>
            {props.breadcrumb}
            <h1 className='text-2xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-3xl'>
              {props.title}
            </h1>
            {props.description != null && (
              <div className='text-muted-foreground max-w-2xl text-sm leading-6 text-pretty'>
                {props.description}
              </div>
            )}
          </div>
          {props.actions}
        </Card>
      </section>
    )
  }

  return (
    <div
      data-slot='page-header'
      data-sticky={props.sticky || undefined}
      className='rounded-panel bg-card shadow-panel flex min-w-0 shrink-0 flex-col gap-2 px-4 py-3 md:px-5 md:py-4'
    >
      {props.breadcrumb}
      <div className='flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2'>
        {props.titleAsChild ? (
          props.title
        ) : (
          <h1
            className={cn(
              'min-w-0 text-xl leading-tight font-semibold tracking-tight wrap-anywhere lg:text-2xl',
              props.stackActionsOnMobile && 'max-sm:basis-full'
            )}
          >
            {props.title}
          </h1>
        )}
        {props.actions != null && (
          <div
            data-slot='page-actions'
            className='ms-auto flex max-w-full min-w-0 flex-wrap items-center justify-end gap-2 empty:hidden'
          >
            {props.actions}
          </div>
        )}
      </div>
      {props.description}
    </div>
  )
}
