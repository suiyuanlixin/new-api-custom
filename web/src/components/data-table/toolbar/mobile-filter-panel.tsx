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
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

type DataTableMobileFilterPanelProps = {
  primary: ReactNode
  children?: ReactNode
  actions: ReactNode
  activeCount?: number
  className?: string
}

export function DataTableMobileFilterPanel(
  props: DataTableMobileFilterPanelProps
) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const filters = props.activeCount !== undefined

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className={cn('flex min-w-0 flex-col gap-2', props.className)}
    >
      <div className='flex min-w-0 items-center gap-2'>
        <div className='min-w-0 flex-1 [&_button]:min-h-11 [&_input]:min-h-11'>
          {props.primary}
        </div>
        {props.children != null && (
          <CollapsibleTrigger
            render={
              <Button
                variant={filters ? 'outline' : 'ghost'}
                size={filters ? 'default' : 'icon'}
                className='min-h-11 min-w-11'
              />
            }
          >
            {filters ? (
              <>
                <SlidersHorizontal aria-hidden />
                {t('Filters')}
                {!!props.activeCount && (
                  <Badge>{formatNumber(props.activeCount)}</Badge>
                )}
              </>
            ) : (
              <>
                <span className='sr-only'>
                  {open ? t('Collapse') : t('Expand')}
                </span>
                <ChevronDown
                  aria-hidden
                  className={cn(
                    'motion-safe:transition-transform',
                    open && 'rotate-180'
                  )}
                />
              </>
            )}
          </CollapsibleTrigger>
        )}
      </div>
      {props.children != null && (
        <CollapsibleContent>{props.children}</CollapsibleContent>
      )}
      <div
        role='group'
        aria-label={t('Actions')}
        className='flex min-w-0 flex-wrap items-center justify-end gap-1.5 empty:hidden [&>button]:h-auto [&>button]:min-h-11 [&>button]:max-w-full [&>button]:min-w-11 [&>button]:[overflow-wrap:anywhere] [&>button]:whitespace-normal'
      >
        {props.actions}
      </div>
    </Collapsible>
  )
}
