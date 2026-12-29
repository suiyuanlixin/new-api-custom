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
import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'

import { cn } from '@/lib/utils'

function Collapsible({ ...props }: CollapsiblePrimitive.Root.Props) {
  return <CollapsiblePrimitive.Root data-slot='collapsible' {...props} />
}

function CollapsibleTrigger({
  className,
  variant = 'default',
  ...props
}: CollapsiblePrimitive.Trigger.Props & { variant?: 'default' | 'section' }) {
  const sectionClass =
    variant === 'section' &&
    'flex w-full min-w-0 items-center justify-between gap-3 rounded-control bg-muted px-3 py-2.5 text-left text-sm font-medium hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring'
  return (
    <CollapsiblePrimitive.Trigger
      data-slot='collapsible-trigger'
      className={
        typeof className === 'function'
          ? (state) => cn(sectionClass, className(state))
          : cn(sectionClass, className)
      }
      {...props}
    />
  )
}

function CollapsibleContent({ ...props }: CollapsiblePrimitive.Panel.Props) {
  return (
    <CollapsiblePrimitive.Panel data-slot='collapsible-content' {...props} />
  )
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
