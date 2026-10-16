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
import type {
  UptimeGroupResult,
  UptimeMonitorGroup,
} from '@/features/dashboard/types'
import { compareCatalogNames } from '@/lib/catalog-sorting'

export function getUptimeMonitorGroups(
  category: UptimeGroupResult
): UptimeMonitorGroup[] {
  if (category.groups) {
    return [...category.groups].sort((left, right) =>
      compareCatalogNames(left.name, right.name)
    )
  }

  // Compatibility with older servers. Only the nested API can preserve
  // distinct groups with identical names and configured groups with no monitors.
  const groups = new Map<string, UptimeMonitorGroup>()
  for (const monitor of category.monitors ?? []) {
    const name = monitor.group ?? ''
    let group = groups.get(name)
    if (!group) {
      group = { name, monitors: [] }
      groups.set(name, group)
    }
    group.monitors.push(monitor)
  }
  return [...groups.values()].sort((left, right) =>
    compareCatalogNames(left.name, right.name)
  )
}
