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
  'border-rule text-foreground placeholder:text-muted-foreground h-11 w-full rounded-none border-0 border-b bg-transparent pr-18 pl-12 text-sm font-normal shadow-none transition-colors outline-none hover:border-foreground hover:bg-surface-hover focus-visible:border-ring focus-visible:shadow-[inset_0_-1px_var(--ring)] focus-visible:ring-0'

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
        className='text-muted-foreground/60 pointer-events-none absolute top-1/2 left-5 z-10 size-4 -translate-y-1/2'
        aria-hidden='true'
      />
      {props.children}
      <div className='pointer-events-none absolute top-1/2 right-4 z-10 flex -translate-y-1/2 items-center gap-1'>
        {props.endAction ? (
          <div className='pointer-events-auto'>{props.endAction}</div>
        ) : (
          <kbd className='bg-muted text-muted-foreground rounded-row hidden border px-1.5 py-0.5 font-mono text-[10px] select-none sm:inline-block'>
            ⌘K
          </kbd>
        )}
      </div>
    </div>
  )
}
