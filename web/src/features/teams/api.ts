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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api'
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { useTeamWorkspace } from './workspace'

export type TeamRole = 'owner' | 'admin' | 'member'
export type Team = {
  id: number
  name: string
  description: string
  role: TeamRole
  owner_id: number
  pricing_group: string
  timezone: string
  daily_limit: number | null
  monthly_limit: number | null
  balance: number
  reserved: number
  next_owner_id: number
  transfer_until: number
  link_expiry: number
}
export type MemberEdit = {
  generation: string
  revision: number
  nickname: string
  remark: string
  available_quota?: number
  admin_restrictions?: number
}
export type Member = MemberEdit & {
  available_quota: number
  disabled: boolean
  admin_restrictions: number
  user_id: number
  username: string
  role: TeamRole
}
export type Invitation = {
  id: number
  team_id: number
  team_name: string
  user_id: number
  username: string
  kind: 'invite' | 'apply'
  expires_at: number
}
export type TeamIndex = { teams: Team[]; invites: Invitation[] }
export type TeamOverview = {
  membership_generation: string
  my_available_quota: number | null
  can_manage_members: boolean
  can_read_all_logs: boolean
  used_quota: number
  request_count: number
  team: Team
  role: TeamRole
  groups: Record<string, string>
  auto_groups: string[]
  day_spent: number
  month_spent: number
  relay_enabled: boolean
}
export type TeamKey = {
  id: number
  kind: string
  holder_id: number
  creator_id: number
  name: string
  enabled: boolean
  masked: string
  quota_limit: number | null
  used_quota: number
  expired_time: number
  model_limits: string
  allow_ips: string
  cross_group_retry: boolean
  auto_groups: string[] | null
  created_at: number
  routing_group: string
}
export type Entry = {
  id: number
  actor_id: number
  kind: string
  amount: number
  created_at: number
}
export type Usage = {
  id: number
  member_id: number
  model_name: string
  prompt_tokens: number | null
  completion_tokens: number | null
  task_id?: string
  charge: number
  state: string
  request_id: string
  created_at: number
}
export type Audit = {
  id: number
  actor_id: number
  target_id: number
  action: string
  created_at: number
}
export type TeamAction = {
  path: string
  data?: unknown
  method?: 'post' | 'patch'
  proof?: string
}
export function useTeamData<T>(path: string, enabled = true) {
  const uid = useAuthStore((s) => s.auth.user?.id)
  const workspace = useTeamWorkspace()
  return useQuery({
    queryKey: workspace
      ? [
          'teams',
          uid,
          path,
          workspace.role,
          workspace.can_manage_members,
          workspace.can_read_all_logs,
        ]
      : ['teams', uid, path],
    enabled: enabled && !!uid,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: 30000,
    meta: { errorToast: false, errorRedirect: false },
    queryFn: async ({ signal }) =>
      requireServerSuccess(
        (
          await api.get<{ success: boolean; data: T }>(`/api/teams${path}`, {
            signal,
            // TanStack Query shares live observers. Its new request after a
            // remount must never reuse the previous, already-aborted signal.
            disableDuplicate: true,
          })
        ).data
      ).data,
  })
}
export function useTeamAction({ refetchOnSuccess = true } = {}) {
  const cache = useQueryClient()
  const uid = useAuthStore((s) => s.auth.user?.id)
  return useMutation({
    gcTime: 0,
    mutationFn: async (action: TeamAction) =>
      requireServerSuccess(
        (
          await api.request<{ success: boolean; data: unknown }>({
            url: `/api/teams${action.path}`,
            method: action.method ?? 'post',
            data: action.data ?? {},
            headers: action.proof
              ? { 'X-Security-Proof': action.proof }
              : undefined,
          })
        ).data
      ).data,
    onSuccess: () =>
      cache.invalidateQueries({
        queryKey: ['teams', uid],
        refetchType: refetchOnSuccess ? 'active' : 'none',
      }),
    onError: (error) => handleServerError(error),
  })
}
