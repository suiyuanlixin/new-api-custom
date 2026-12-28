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
import type { PricingModel, PricingVendor } from '@/features/pricing/types'
import { compareCatalogNames } from '@/lib/catalog-sorting'

import { monitorStatusFilter } from './status'

function configuredMonitorGroups(
  category: UptimeGroupResult
): UptimeMonitorGroup[] {
  if (category.groups) return category.groups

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
  return [...groups.values()]
}

export type MonitorCatalogModel = Pick<
  PricingModel,
  'model_name' | 'icon' | 'vendor_name' | 'vendor_icon'
>

type VendorSection = {
  name: string
  icon?: string
  emptySources: string[]
  cards: {
    key: string
    groupKey: string
    source: string
    group: UptimeMonitorGroup
  }[]
}

// Kuma IDs are local to a status page; the same vendor may span multiple pages.
export function buildMonitorBoard(
  sources: readonly UptimeGroupResult[],
  models: readonly MonitorCatalogModel[] = [],
  vendors: readonly PricingVendor[] = []
) {
  const catalog = new Map(models.map((model) => [model.model_name, model]))
  const vendorsByName = new Map(
    vendors.map((v) => [v.name.trim().toLowerCase(), v])
  )
  const statusCounts = new Map<string, number>()
  const sections = new Map<string, VendorSection>()
  const occurrences = new Map<string, number>()
  let total = 0

  function sectionFor(vendor: string) {
    const key = vendor.trim().toLowerCase()
    let section = sections.get(key)
    if (!section) {
      const configured = vendorsByName.get(key)
      section = {
        name: configured?.name ?? vendor.trim(),
        icon: configured?.icon,
        cards: [],
        emptySources: [],
      }
      sections.set(key, section)
    }
    return section
  }

  for (const source of sources) {
    const name = source.categoryName
    const occurrence = occurrences.get(name) ?? 0
    occurrences.set(name, occurrence + 1)
    const sourceVendor = vendorsByName.get(name.trim().toLowerCase())?.name
    const groups = configuredMonitorGroups(source)
    if (!groups.length) {
      const { emptySources } = sectionFor(name)
      if (!emptySources.includes(name)) emptySources.push(name)
      continue
    }

    // Explicit bindings can identify a custom monitor label, but a shared probe
    // whose bindings do not agree on a known vendor cannot identify one.
    const boundVendors = new Map<number, string | null>()
    for (const { monitorId, model } of source.probes ?? []) {
      const vendor = catalog.get(model)?.vendor_name?.trim() || null
      const previous = boundVendors.get(monitorId)
      if (previous === undefined) boundVendors.set(monitorId, vendor)
      else if (previous !== vendor) boundVendors.set(monitorId, null)
    }

    const groupOccurrences = new Map<number | string, number>()
    for (const group of groups) {
      // A monitor label is not necessarily a model ID. Keep the configured
      // source/group as a fallback; never guess a vendor from a name prefix.
      const fallback =
        vendorsByName.get(group.name.trim().toLowerCase())?.name ??
        sourceVendor ??
        (name.trim() || group.name)
      const byVendor = new Map<VendorSection, UptimeMonitorGroup['monitors']>()
      if (!group.monitors.length) byVendor.set(sectionFor(fallback), [])
      for (const monitor of group.monitors) {
        const status = monitorStatusFilter(monitor.status)
        statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1)
        const section = sectionFor(
          catalog.get(monitor.name)?.vendor_name?.trim() ||
            (monitor.id !== undefined && boundVendors.get(monitor.id)) ||
            fallback
        )
        const monitors = byVendor.get(section)
        if (monitors) monitors.push(monitor)
        else byVendor.set(section, [monitor])
      }
      total += group.monitors.length
      // An omitted Kuma group ID can arrive as zero, even on same-name groups.
      const groupId = group.id || group.name
      const groupOccurrence = groupOccurrences.get(groupId) ?? 0
      groupOccurrences.set(groupId, groupOccurrence + 1)
      const groupKey = JSON.stringify([
        name,
        occurrence,
        groupId,
        groupOccurrence,
      ])
      // Before the optional catalog arrives, a selection belongs to the whole
      // Kuma group. Each vendor can then override that selection independently.
      for (const [section, monitors] of byVendor) {
        section.cards.push({
          key: catalog.size
            ? JSON.stringify([groupKey, section.name])
            : groupKey,
          groupKey,
          source: name,
          group: { ...group, monitors },
        })
      }
    }
  }
  // Preserve provider order and the first configured monitor in each card.
  for (const section of sections.values()) {
    section.cards.sort((a, b) =>
      compareCatalogNames(a.group.name, b.group.name)
    )
  }
  return { total, sections: [...sections.values()], catalog, statusCounts }
}

export type MonitorBoard = ReturnType<typeof buildMonitorBoard>
