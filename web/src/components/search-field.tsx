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
import { Search } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export const searchFieldControlClassName =
  'bg-muted text-foreground placeholder:text-muted-foreground h-11 w-full rounded-xl pr-12 pl-10 text-sm font-normal transition-colors outline-none hover:bg-secondary focus-visible:ring-primary focus-visible:ring-2 sm:pr-18'

// The console Search requires SearchProvider; InputGroup addons focus an input.
// Share the public search appearance while allowing an input or dialog trigger.
export function SearchField(props: {
  children: ReactNode
  endAction?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('relative w-full', props.className)}>
      <Search
        className='text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2'
        aria-hidden='true'
      />
      {props.children}
      <div className='pointer-events-none absolute top-1/2 right-3 z-10 flex -translate-y-1/2 items-center gap-1'>
        {props.endAction ? (
          <div className='pointer-events-auto'>{props.endAction}</div>
        ) : (
          <kbd className='bg-card text-muted-foreground hidden rounded px-1.5 py-0.5 font-mono text-[10px] select-none sm:inline-block'>
            ⌘K
          </kbd>
        )}
      </div>
    </div>
  )
}
