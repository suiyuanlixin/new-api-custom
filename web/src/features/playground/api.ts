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
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'

import { API_ENDPOINTS } from './constants'
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  ModelOption,
  GroupOption,
} from './types'

/**
 * Send chat completion request (non-streaming)
 */
export async function teamPlaygroundHeaders(
  teamId: number,
  payload: ChatCompletionRequest,
  signal?: AbortSignal
) {
  const response = await api.post<{ success: boolean; data?: { key: string } }>(
    `/api/teams/${teamId}/keys`,
    { action: 'playground', group: payload.group, model: payload.model },
    { signal }
  )
  const key = requireServerSuccess(response.data).data?.key
  if (!key?.startsWith('sk-tm_')) throw new Error('Team access denied')
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }
}
export async function sendChatCompletion(
  payload: ChatCompletionRequest,
  signal?: AbortSignal,
  teamId?: number
): Promise<ChatCompletionResponse> {
  if (teamId) {
    const headers = await teamPlaygroundHeaders(teamId, payload, signal)
    const response = await fetch('/v1/chat/completions', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payload, group: undefined }),
      signal,
      credentials: 'omit',
      redirect: 'error',
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error?.message ?? 'Request failed')
    return result
  }
  const res = await api.post(API_ENDPOINTS.CHAT_COMPLETIONS, payload, {
    signal,
    skipErrorHandler: true,
  } as Record<string, unknown>)
  return res.data
}

/**
 * Get user available models
 */
export async function getUserModels(
  group: string,
  teamId?: number
): Promise<ModelOption[]> {
  const res = await api.get(
    teamId ? `/api/teams/${teamId}/models` : API_ENDPOINTS.USER_MODELS,
    {
      params: { group },
    }
  )
  const { data } = res
  requireServerSuccess(data)

  if (!data.success || !Array.isArray(data.data)) {
    return []
  }

  return data.data.map((model: string) => ({
    label: model,
    value: model,
  }))
}

/**
 * Get user groups
 */
export async function getUserGroups(teamId?: number): Promise<GroupOption[]> {
  const res = await api.get(
    teamId ? `/api/teams/${teamId}/groups` : API_ENDPOINTS.USER_GROUPS
  )
  const { data } = res
  requireServerSuccess(data)

  if (!data.success || !data.data) {
    return []
  }

  const groupData = data.data as Record<
    string,
    { desc: string; ratio: number | string }
  >

  // label is for button display (name only); desc is for dropdown content
  return Object.entries(groupData).map(([group, info]) => ({
    label: group,
    value: group,
    ratio: info.ratio,
    desc: info.desc,
  }))
}
