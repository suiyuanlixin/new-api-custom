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
import { useQuery } from '@tanstack/react-query'

import {
  getServerErrorStatus,
  requireServerSuccess,
} from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { getUptimeStatus } from '../api'

// The full channel-status page uses this cached query while it is open.
// A denied refresh must discard the last snapshot, even if the next refresh is offline.
export function useUptimeStatus(autoRefresh = false) {
  const viewer = useAuthStore((s) => s.auth.user?.id)
  return useQuery({
    queryKey: ['uptime-status', viewer ?? 'public'],
    queryFn: async () => {
      try {
        return requireServerSuccess(await getUptimeStatus()).data ?? []
      } catch (error) {
        const status = getServerErrorStatus(error)
        if (status === 401 || status === 403) return null
        throw error
      }
    },
    staleTime: 60_000,
    refetchInterval: autoRefresh ? 60_000 : false,
    refetchIntervalInBackground: false,
    retry: false,
    meta: { errorToast: false, errorRedirect: false },
  })
}
