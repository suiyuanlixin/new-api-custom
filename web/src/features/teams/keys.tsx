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
  ApiResponse,
  ApiKeyFormData,
  GetApiKeysResponse,
  SearchApiKeysParams,
} from '@/features/keys/types'
import { api } from '@/lib/api'

import type { TeamKey } from './api'

export async function teamKeyList(
  teamId: number,
  params: SearchApiKeysParams
): Promise<GetApiKeysResponse> {
  type Row = TeamKey & {
    can_read: boolean
    can_manage: boolean
    accessed_time: number
    allowed_user_ids?: number[]
    needs_reissue: boolean
  }
  type Page = ApiResponse<{
    page: number
    page_size: number
    total: number
    items: Row[]
  }>
  const root = `/api/teams/${teamId}/console/keys`
  const { p, size, keyword, token } = params
  const result =
    keyword || token
      ? await api.post<Page>(
          `${root}/search`,
          { keyword, token },
          { params: { p, size } }
        )
      : await api.get<Page>(root, { params: { p, size } })
  const { data, ...response } = result.data
  return {
    ...response,
    data: data && {
      ...data,
      items: data.items.map((k) => {
        let status = 1
        if (!k.enabled || k.needs_reissue) status = 2
        else if (k.expired_time > 0 && k.expired_time <= Date.now() / 1000) {
          status = 3
        } else if (k.quota_limit !== null && k.used_quota >= k.quota_limit) {
          status = 4
        }
        return {
          id: k.id,
          name: k.name,
          key: k.masked,
          can_read: k.can_read,
          can_manage: k.can_manage,
          allowed_user_ids: k.allowed_user_ids,
          needs_reissue: k.needs_reissue,
          status,
          group: k.routing_group,
          expired_time: k.expired_time || -1,
          created_time: k.created_at,
          accessed_time: k.accessed_time,
          auto_groups: k.auto_groups,
          cross_group_retry: k.cross_group_retry,
          allow_ips: k.allow_ips,
          model_limits: k.model_limits,
          model_limits_enabled: !!k.model_limits,
          allow_user_quota_query: false,
          used_quota: k.used_quota,
          unlimited_quota: k.quota_limit === null,
          remain_quota:
            k.quota_limit === null ? 0 : k.quota_limit - k.used_quota,
        }
      }),
    },
  }
}
export type TeamKeyFormData = ApiKeyFormData & { allowed_user_ids?: number[] }

export async function teamKeyAction<T = unknown>(
  teamId: number,
  action: string,
  ids: number[],
  fields?: TeamKeyFormData
) {
  return (
    await api.post<ApiResponse<T>>(`/api/teams/${teamId}/keys`, {
      ...fields,
      action,
      ids,
    })
  ).data
}
