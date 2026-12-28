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

import { cn } from '@/lib/utils'

export function SectionPageHeader(props: {
  title: ReactNode
  actions?: ReactNode
  description?: ReactNode
  breadcrumb?: ReactNode
  stackActionsOnMobile?: boolean
}) {
  return (
    <div
      data-slot='page-header'
      className='rounded-panel bg-card shadow-panel flex min-w-0 shrink-0 flex-col gap-2 px-4 py-3 md:px-5 md:py-4'
    >
      {props.breadcrumb}
      <div className='flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3'>
        <h2
          className={cn(
            'min-w-0 text-lg font-semibold tracking-tight wrap-anywhere sm:text-xl',
            props.stackActionsOnMobile && 'max-sm:basis-full'
          )}
        >
          {props.title}
        </h2>
        {props.actions != null && (
          <div className='flex max-w-full min-w-0 flex-wrap items-center gap-2 empty:hidden md:justify-end'>
            {props.actions}
          </div>
        )}
      </div>
      {props.description}
    </div>
  )
}
