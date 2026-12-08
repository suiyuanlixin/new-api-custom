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
import {
  Check,
  CircleHelp,
  Hourglass,
  Unplug,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

import type { StatusVariant } from '@/components/status-badge'
import { SUCCESS_RATE_DOT_CLASS } from '@/features/performance-metrics/lib/format'

const STATUSES: Record<
  number,
  {
    labelKey: string
    variant: StatusVariant
    barClassName: string
    colorClassName: string
    icon: LucideIcon
  }
> = {
  1: {
    labelKey: 'Operational',
    icon: Check,
    variant: 'success',
    barClassName: `h-5 ${SUCCESS_RATE_DOT_CLASS.excellent}`,
    colorClassName: SUCCESS_RATE_DOT_CLASS.excellent,
  },
  0: {
    labelKey: 'Down',
    icon: Unplug,
    variant: 'danger',
    barClassName: `h-3 ${SUCCESS_RATE_DOT_CLASS.critical}`,
    colorClassName: SUCCESS_RATE_DOT_CLASS.critical,
  },
  2: {
    labelKey: 'Pending',
    icon: Hourglass,
    variant: 'warning',
    barClassName: `h-4 ${SUCCESS_RATE_DOT_CLASS.warning}`,
    colorClassName: SUCCESS_RATE_DOT_CLASS.warning,
  },
  3: {
    labelKey: 'Maintenance',
    variant: 'info',
    barClassName: 'h-3.5 bg-info',
    colorClassName: 'bg-info',
    icon: Wrench,
  },
}

export function monitorStatusFilter(status: number) {
  return Object.hasOwn(STATUSES, status) ? String(status) : 'unknown'
}

export function getMonitorStatus(status: number) {
  return (
    STATUSES[status] ?? {
      labelKey: 'Unknown',
      icon: CircleHelp,
      variant: 'neutral' as const,
      barClassName: 'h-2 bg-muted-foreground/75',
      colorClassName: 'bg-muted-foreground/75',
    }
  )
}
