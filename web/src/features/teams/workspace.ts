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
import { createContext, useContext } from 'react'

import type { TeamOverview } from './api'

// Null is the personal workspace. Team pages only mount below a verified membership.
export const TeamWorkspace = createContext<TeamOverview | null>(null)
export const useTeamWorkspace = () => useContext(TeamWorkspace)

export const teamPages: Record<string, string> = {
  workspaces: '/workspaces',
  overview: '/dashboard/overview',
  analytics: '/dashboard/models',
  flow: '/dashboard/models',
  users: '/dashboard/models',
  keys: '/keys',
  logs: '/usage-logs/common',
  tasks: '/usage-logs/task',
  audit: '/usage-logs/audit',
  playground: '/playground',
  wallet: '/wallet',
  settings: '/profile',
  tickets: '/tickets',
  members: '/users',
}
export function teamIdFromPath(path: string) {
  const match = /^\/teams\/([1-9]\d*)\//.exec(path)
  return match ? Number(match[1]) : undefined
}
