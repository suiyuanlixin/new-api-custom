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
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { z } from 'zod'

import { getUserProfile } from '@/features/profile/api'
import { api, type ApiRequestConfig } from '@/lib/http-client'
import {
  getServerErrorStatus,
  requireServerSuccess,
} from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

// Recheck private data on each visit, even if an old observer or cache entry remains.
export const ticketQueryOptions = {
  gcTime: 0,
  staleTime: 0,
  refetchOnWindowFocus: true,
  retry: false,
} as const

export const ticketSearch = z.object({
  compose: z.literal(true).optional().catch(undefined),
  ticket: z.coerce.number().int().positive().optional().catch(undefined),
})
export type TicketScope = 'self' | 'admin' | number
export type TicketStatus = 'awaiting_staff' | 'awaiting_user' | 'closed'
export type Ticket = {
  id: number
  user_id: number
  username: string
  title: string
  status: TicketStatus
  created_at: number
  updated_at: number
  message_count: number
}
export type TicketMessage = {
  id: number
  staff: boolean
  body: string
  created_at: number
  attachments: { id: number; mime_type: string }[]
}
export type TicketThread = {
  ticket: Ticket
  messages: TicketMessage[]
  next_before?: number
}
export type TicketPage = { total: number; items: Ticket[] }

type Response<T> = { success: boolean; data: T; message: string }

export function useTicketClient(scope: TicketScope) {
  const userId = useAuthStore((s) => s.auth.user?.id)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const request = useCallback(
    async <T>(path: string, config: ApiRequestConfig = {}): Promise<T> => {
      try {
        const response = await api.request<Response<T>>({
          ...config,
          url:
            typeof scope === 'number'
              ? `/api/teams/${scope}/tickets${path}`
              : `/api/tickets/${scope}${path}`,
        })
        if (config.responseType === 'blob') return response.data as T
        return requireServerSuccess(response.data).data
      } catch (error) {
        if (
          scope === 'admin' &&
          getServerErrorStatus(error) === 403 &&
          userId === useAuthStore.getState().auth.user?.id
        ) {
          const auth = useAuthStore.getState().auth
          if (auth.user) {
            auth.setUser({
              ...auth.user,
              permissions: {
                ...auth.user.permissions,
                admin_permissions: {
                  ...auth.user.permissions?.admin_permissions,
                  ticket: { manage: false },
                },
              },
            })
          }
          const denied = { queryKey: ['tickets', userId, 'admin'] }
          void cache.cancelQueries(denied)
          cache.removeQueries(denied)
          void navigate({ to: '/403', replace: true })
          // A role downgrade can also revoke a formerly implicit superuser grant.
          void getUserProfile()
            .then((r) => {
              const current = useAuthStore.getState().auth
              if (
                r.success &&
                r.data &&
                r.data.id === userId &&
                current.user &&
                current.user.id === userId
              ) {
                current.setUser({
                  ...current.user,
                  role: r.data.role,
                  permissions: {
                    ...r.data.permissions,
                    admin_permissions: {
                      ...r.data.permissions?.admin_permissions,
                      ticket: { manage: false },
                    },
                  },
                })
              }
            })
            .catch(() => {})
        }
        throw error
      }
    },
    [cache, navigate, scope, userId]
  )
  return {
    request,
    route:
      typeof scope === 'number'
        ? {
            to: '/teams/$teamId/$section' as const,
            params: { teamId: String(scope), section: 'tickets' },
          }
        : {
            to:
              scope === 'admin'
                ? ('/manage-tickets' as const)
                : ('/tickets' as const),
          },
    scope,
    userId,
    key: ['tickets', userId, scope] as const,
    refresh: () => cache.invalidateQueries({ queryKey: ['tickets', userId] }),
  }
}
export type TicketClient = ReturnType<typeof useTicketClient>
