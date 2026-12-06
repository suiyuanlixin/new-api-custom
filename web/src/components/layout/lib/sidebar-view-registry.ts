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
import { SYSTEM_SETTINGS_VIEW } from '../config/system-settings.config'
import type { SidebarView } from '../types'

/**
 * Registered nested sidebar views.
 *
 * Each entry describes a contextual sidebar that replaces the root
 * navigation when the user enters that workspace (Vercel-style
 * "drill-in" pattern). Add new entries here to register a new view.
 *
 * Match priority is array order; the first matching `pathPattern` wins.
 */
const SIDEBAR_VIEWS: readonly SidebarView[] = [SYSTEM_SETTINGS_VIEW]

/**
 * Resolve the active nested view for the given path.
 *
 * @returns Matching {@link SidebarView}, or `null` when the root
 *          navigation should be displayed.
 */
export function resolveSidebarView(pathname: string): SidebarView | null {
  const team = /^\/teams\/([1-9]\d*)\//.exec(pathname)
  if (team) {
    const root = `/teams/${team[1]}/`
    return {
      id: `team-${team[1]}`,
      pathPattern: /^\/teams\//,
      parent: { to: '/workspaces', label: 'Workspaces' },
      getNavGroups: (t) => [
        {
          id: 'team',
          title: t('Team'),
          items: [
            { title: t('Overview'), url: `${root}overview` },
            { title: t('Dashboard'), url: `${root}analytics` },
            { title: t('API Keys'), url: `${root}keys` },
            { title: t('Playground'), url: `${root}playground` },
            { title: t('Usage Logs'), url: `${root}logs` },
            { title: t('Task Logs'), url: `${root}tasks` },
            { title: t('Audit Logs'), url: `${root}audit` },
            { title: t('Team members'), url: `${root}members` },
            { title: t('Wallet'), url: `${root}wallet` },
            { title: t('Team tickets'), url: `${root}tickets` },
            { title: t('Team settings'), url: `${root}settings` },
          ],
        },
      ],
    }
  }
  return SIDEBAR_VIEWS.find((view) => view.pathPattern.test(pathname)) ?? null
}
