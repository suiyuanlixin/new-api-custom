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

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const podium: Record<number, string> = {
  1: 'bg-podium-gold text-foreground',
  2: 'bg-podium-silver text-foreground',
  3: 'bg-podium-bronze text-foreground',
}

export function RankingRow(props: {
  rank: number
  color?: string
  children: ReactNode
}) {
  return (
    <li
      value={props.rank}
      className='bg-muted rounded-tile hover:bg-secondary focus-within:bg-accent flex min-h-16 min-w-0 items-center gap-2 px-3 py-2.5 transition-colors md:gap-3 md:px-4'
    >
      <Badge
        variant='secondary'
        className={cn(
          'text-foreground size-7 rounded-control p-0 font-mono text-xs font-semibold tabular-nums',
          podium[props.rank]
        )}
      >
        {props.rank}
      </Badge>
      {props.color && (
        <span
          aria-hidden='true'
          className='size-2.5 shrink-0 rounded-full'
          style={{ backgroundColor: props.color }}
        />
      )}
      {props.children}
    </li>
  )
}
