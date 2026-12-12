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
import { useLocation } from '@tanstack/react-router'
import type { TFunction } from 'i18next'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { resolveSidebarView } from '@/components/layout/lib/sidebar-view-registry'
import type {
  NavGroup,
  ResolvedSidebarView,
  SidebarBadges,
} from '@/components/layout/types'
import { useModelPricingIssueBadge } from '@/features/system-settings/models/pricing-issues'
import { useTeamData, type TeamOverview } from '@/features/teams/api'
import { teamIdFromPath, teamPages } from '@/features/teams/workspace'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { useSidebarConfig } from './use-sidebar-config'
import { useSidebarData } from './use-sidebar-data'

/** Sentinel key used for the root navigation in animation `key=` props */
const ROOT_VIEW_KEY = '__root'

// Reorganize already-visible entries without changing the persisted sidebar
// modules, role checks, or personal-to-team route mapping.
function groupWorkspaceNavigation(
  groups: NavGroup[],
  t: TFunction
): NavGroup[] {
  const byId = new Map(groups.map((group) => [group.id, group]))
  const general = byId.get('general')?.items ?? []
  const workbench: NavGroup = {
    id: 'workbench',
    title: t('Workbench'),
    items: [],
  }
  const logs: NavGroup = { id: 'logs', title: t('Logs'), items: [] }
  for (const item of general) {
    const url = item.url
    const isLog =
      typeof url === 'string' &&
      (url.startsWith('/usage-logs/') ||
        /^\/teams\/\d+\/(logs|audit|tasks)$/.test(url))
    if (isLog) logs.items.push(item)
    else workbench.items.push(item)
  }

  const chat = byId.get('chat')
  const account = byId.get('personal')
  const gateway: NavGroup = {
    id: 'gateway',
    title: t('Gateway Management'),
    items: [],
  }
  const operations: NavGroup = {
    id: 'user-operations',
    title: t('Users & Operations'),
    items: [],
  }
  const system: NavGroup = {
    id: 'system-management',
    title: t('System Management'),
    items: [],
  }
  for (const item of byId.get('admin')?.items ?? []) {
    switch (item.url) {
      case '/channels':
      case '/models/metadata':
      case '/task-plugins':
      case '/request-processing':
        gateway.items.push(item)
        break
      case '/system-info':
      case '/system-settings/site':
        system.items.push(item)
        break
      default:
        operations.items.push(item)
    }
  }

  return [
    workbench,
    logs,
    ...(chat ? [{ ...chat, title: t('AI Tools') }] : []),
    ...(account ? [account] : []),
    gateway,
    operations,
    system,
  ].filter((group) => group.items.length > 0)
}

/**
 * Resolve the active sidebar view for the current location.
 *
 * - Returns the matching nested {@link SidebarView} (with its nav
 *   groups) when the URL belongs to a registered drill-in workspace.
 * - Otherwise returns the root navigation, narrowed by:
 *     · admin-only group visibility (role-based);
 *     · `useSidebarConfig` (admin × user `sidebar_modules` overlay).
 *
 * Nested views are intentionally NOT passed through `useSidebarConfig`
 * — those filters target known dashboard URLs only, and gating is
 * already enforced at the route level (`beforeLoad` redirects).
 */
export function useSidebarView(): ResolvedSidebarView {
  const { t } = useTranslation()
  const pathname = useLocation({ select: (l) => l.pathname })
  const userRole = useAuthStore((s) => s.auth.user?.role)
  const teamId = teamIdFromPath(pathname)
  const modelPricingBadge = useModelPricingIssueBadge(!teamId)
  const badges: SidebarBadges = { modelPricing: modelPricingBadge }
  const rootSidebarData = useSidebarData(badges)
  const configFilteredRoot = useSidebarConfig(rootSidebarData.navGroups)

  const rootNavGroups = useMemo<NavGroup[]>(() => {
    const role = userRole ?? ROLE.GUEST
    const isAdmin = role >= ROLE.ADMIN
    return configFilteredRoot
      .filter((group) => (group.id === 'admin' ? isAdmin : true))
      .map((group) => {
        const items = group.items.filter(
          (item) => item.requiredRole === undefined || role >= item.requiredRole
        )
        return items.length === group.items.length ? group : { ...group, items }
      })
  }, [configFilteredRoot, userRole])

  const { data: info, isError } = useTeamData<TeamOverview>(
    `/${teamId}/view/overview`,
    !!teamId
  )
  if (teamId) {
    const groups = configFilteredRoot
      .map((group) => ({
        ...group,
        items: group.items.flatMap((item) => {
          const section = Object.keys(teamPages).find(
            (key) => teamPages[key] === item.url
          )
          if (
            !section ||
            (section === 'members' && (isError || !info?.can_manage_members))
          ) {
            return []
          }
          const titles: Record<string, string> = {
            members: t('Team members'),
            settings: t('Team settings'),
            tickets: t('Team tickets'),
          }
          const root = `/teams/${teamId}/`
          return [
            {
              ...item,
              url: root + section,
              items: undefined,
              type: undefined,
              activeUrls:
                section === 'analytics'
                  ? [`${root}flow`, `${root}users`]
                  : undefined,
              title: titles[section] ?? item.title,
            },
          ]
        }),
      }))
      .filter((group) => group.items.length)
    const team: NavGroup = {
      id: 'personal',
      title: t('Team'),
      items: [
        ...(groups.find((group) => group.id === 'personal')?.items ?? []),
        ...(groups.find((group) => group.id === 'admin')?.items ?? []),
      ],
    }
    return {
      key: `team-${teamId}`,
      view: null,
      navGroups: groupWorkspaceNavigation(
        [
          ...groups.filter(
            (group) => group.id !== 'personal' && group.id !== 'admin'
          ),
          team,
        ],
        t
      ),
    }
  }
  const view = resolveSidebarView(pathname)

  if (view) {
    return {
      key: view.id,
      view,
      navGroups: view.getNavGroups(t, badges),
    }
  }

  return {
    key: ROOT_VIEW_KEY,
    view: null,
    navGroups: groupWorkspaceNavigation(rootNavGroups, t),
  }
}
