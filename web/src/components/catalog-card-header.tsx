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

import { CardHeader } from '@/components/ui/card'

export function CatalogCardHeader(props: {
  title: string
  subtitle?: string
  icon: ReactNode
  initial: string
  heading?: 'h3' | 'h4'
  children?: ReactNode
}) {
  const Heading = props.heading ?? 'h3'
  return (
    <CardHeader className='flex flex-row items-start gap-3'>
      <div
        aria-hidden
        data-model-icon
        className='bg-muted/50 text-foreground flex size-10 shrink-0 items-center justify-center rounded-lg [&_img]:size-7! [&_svg]:size-7!'
      >
        {props.icon || (
          <span className='text-muted-foreground text-sm font-bold'>
            {props.initial}
          </span>
        )}
      </div>
      <div className='min-w-0 flex-1'>
        <Heading
          title={props.title}
          className='line-clamp-2 font-mono text-[15px] leading-snug font-semibold wrap-anywhere'
        >
          {props.title}
        </Heading>
        {props.subtitle && (
          <p
            title={props.subtitle}
            className='text-muted-foreground mt-1 truncate text-xs'
          >
            {props.subtitle}
          </p>
        )}
      </div>
      {props.children}
    </CardHeader>
  )
}
