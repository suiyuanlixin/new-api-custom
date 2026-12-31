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
import type { UptimeHeartbeat } from '@/features/dashboard/types'
import { teamKeyAction, teamKeyList } from '@/features/teams/keys'
import { api } from '@/lib/api'

import type {
  ApiKey,
  ApiResponse,
  GetApiKeysParams,
  GetApiKeysResponse,
  SearchApiKeysParams,
  ApiKeyFormData,
  TokenAutoGroupsConfig,
} from './types'

// ============================================================================
// API Key Management
// ============================================================================

// Get paginated API keys list
export async function getApiKeys(
  params: GetApiKeysParams = {},
  teamId?: number
): Promise<GetApiKeysResponse> {
  if (teamId) return teamKeyList(teamId, params)
  const { p = 1, size = 10 } = params
  const res = await api.get(`/api/token/?p=${p}&size=${size}`)
  return res.data
}

// Search API keys by keyword or token (with pagination)
export async function searchApiKeys(
  params: SearchApiKeysParams,
  teamId?: number
): Promise<GetApiKeysResponse> {
  if (teamId) return teamKeyList(teamId, params)
  const { keyword = '', token = '', p, size } = params
  const queryParams = new URLSearchParams()
  if (keyword) queryParams.set('keyword', keyword)
  if (token) queryParams.set('token', token)
  if (p != null) queryParams.set('p', String(p))
  if (size != null) queryParams.set('size', String(size))
  const res = await api.get(`/api/token/search?${queryParams.toString()}`)
  return res.data
}

// The team console only returns masked metadata in descending ID order.
// Resolve deep links there without ever requesting a bearer or personal key.
export async function getApiKey(
  id: number,
  teamId?: number
): Promise<ApiResponse<ApiKey>> {
  if (teamId === undefined) {
    return (await api.get(`/api/token/${id}`)).data
  }

  const size = 100
  let page = 1
  let first = 1
  let last = Infinity
  while (first <= last) {
    const { success, data, message } = await teamKeyList(teamId, {
      p: page,
      size,
    })
    if (!success || !data?.items.length) return { success: false, message }
    const key = data.items.find((entry) => entry.id === id)
    if (key?.can_manage) return { success: true, data: key }
    last = Math.min(last, Math.ceil(data.total / (data.page_size || size)))
    if (id > data.items[0].id) last = page - 1
    else if (id < (data.items.at(-1)?.id ?? 0)) first = page + 1
    else break
    page = Math.floor((first + last) / 2)
  }
  return { success: false }
}

// Get the current user's global Auto order and the per-token selection limit.
export async function getTokenAutoGroups(
  teamId?: number
): Promise<ApiResponse<TokenAutoGroupsConfig>> {
  const res = await api.get(
    teamId ? `/api/teams/${teamId}/auto-groups` : '/api/token/auto-groups'
  )
  return res.data
}

// Create a new API key
export async function createApiKey(
  data: ApiKeyFormData
): Promise<ApiResponse<ApiKey>> {
  const res = await api.post('/api/token/', data)
  return res.data
}

// Update an existing API key
export async function updateApiKey(
  data: ApiKeyFormData & { id: number }
): Promise<ApiResponse<ApiKey>> {
  const res = await api.put('/api/token/', data)
  return res.data
}

// Delete a single API key
export async function deleteApiKey(
  id: number,
  teamId?: number
): Promise<ApiResponse> {
  if (teamId) return teamKeyAction(teamId, 'delete', [id])
  const res = await api.delete(`/api/token/${id}/`)
  return res.data
}

// Batch delete multiple API keys
export async function batchDeleteApiKeys(
  ids: number[],
  teamId?: number
): Promise<ApiResponse<number>> {
  if (teamId) return teamKeyAction<number>(teamId, 'delete', ids)
  const res = await api.post('/api/token/batch', { ids })
  return res.data
}

// Update API key status (enable/disable)
export async function updateApiKeyStatus(
  id: number,
  status: number,
  teamId?: number
): Promise<ApiResponse<ApiKey>> {
  if (teamId) {
    return teamKeyAction<ApiKey>(teamId, status === 1 ? 'enable' : 'disable', [
      id,
    ])
  }
  const res = await api.put('/api/token/?status_only=true', { id, status })
  return res.data
}

// Fetch the real (unmasked) key for a token by ID
export async function fetchTokenKey(
  id: number,
  teamId?: number
): Promise<{ success: boolean; message?: string; data?: { key: string } }> {
  if (teamId) {
    const result = await fetchTokenKeysBatch([id], teamId)
    return { ...result, data: result.data && { key: result.data.keys[id] } }
  }
  const res = await api.post(`/api/token/${id}/key`)
  return res.data
}

// Batch fetch real (unmasked) keys for multiple tokens
export async function fetchTokenKeysBatch(
  ids: number[],
  teamId?: number
): Promise<{
  success: boolean
  message?: string
  data?: { keys: Record<number, string> }
}> {
  if (teamId) {
    const { data, ...res } = await teamKeyAction<Record<number, string>>(
      teamId,
      'read',
      ids
    )
    return {
      ...res,
      data: data && {
        keys: Object.fromEntries(
          Object.entries(data).map(([id, key]) => [id, key.replace(/^sk-/, '')])
        ),
      },
    }
  }
  const res = await api.post('/api/token/batch/keys', { ids })
  return res.data
}

export async function getTokenGroupStatus(teamId?: number) {
  const res = await api.get<
    ApiResponse<{
      histories: Record<string, UptimeHeartbeat[]>
      complete: boolean
    }>
  >(teamId ? `/api/teams/${teamId}/group-status` : '/api/token/group-status', {
    params: { view: 'groups' },
  })
  return res.data
}
