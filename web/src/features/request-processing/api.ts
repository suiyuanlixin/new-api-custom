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
import type { ApiResponse } from '@/features/profile/types'
import { api } from '@/lib/api'
import { createServerError } from '@/lib/server-error-message'

export type ContentModerationSettings = {
  enabled: boolean
  ban_threshold: number
}

export type ContentModerationViolation = {
  id: number
  user_id: number
  username: string
  team_id: number
  team_key_id: number
  team_member_id: number
  group: string
  model: string
  categories: string[]
  created_at: number
  banned: boolean
  violation_count: number
  ban_threshold: number
  content_retained: boolean
}

export type ContentModerationViolationDetail = ContentModerationViolation & {
  content: string
}

export type ContentModerationViolationList = {
  items: ContentModerationViolation[]
  total: number
  page: number
  page_size: number
}

export type ContentModerationViolationFilters = {
  page: number
  page_size: number
  user_id?: string
  group?: string
  banned?: string
}

function requireSuccess<T>(response: ApiResponse<T>): T {
  if (!response.success || response.data === undefined) {
    throw createServerError(response)
  }
  return response.data
}

export async function getContentModerationSettings() {
  const response = await api.get<ApiResponse<ContentModerationSettings>>(
    '/api/content_moderation/settings'
  )
  return requireSuccess(response.data)
}

export async function saveContentModerationSettings(
  settings: ContentModerationSettings
) {
  const response = await api.put<ApiResponse<ContentModerationSettings>>(
    '/api/content_moderation/settings',
    settings,
    { skipBusinessError: true, skipErrorHandler: true }
  )
  return requireSuccess(response.data)
}

export async function listContentModerationViolations(
  filters: ContentModerationViolationFilters
) {
  const params: Record<string, number | string> = {
    page: filters.page,
    page_size: filters.page_size,
  }
  if (filters.user_id) params.user_id = filters.user_id
  if (filters.group) params.group = filters.group
  if (filters.banned) params.banned = filters.banned
  const response = await api.get<ApiResponse<ContentModerationViolationList>>(
    '/api/content_moderation/violations',
    { params }
  )
  return requireSuccess(response.data)
}

export async function getContentModerationViolation(id: number) {
  const response = await api.get<ApiResponse<ContentModerationViolationDetail>>(
    `/api/content_moderation/violations/${id}`
  )
  return requireSuccess(response.data)
}
