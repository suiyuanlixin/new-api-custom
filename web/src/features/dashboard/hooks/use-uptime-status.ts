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

import { requireServerSuccess } from '@/lib/server-error-message'

import { getUptimeStatus } from '../api'

// The full channel-status page uses this cached query while it is open.
// The backend fetches Kuma on demand and does not provide a cached snapshot.
export function useUptimeStatus(autoRefresh = false) {
  return useQuery({
    queryKey: ['uptime-status'],
    queryFn: async () =>
      requireServerSuccess(await getUptimeStatus()).data ?? [],
    staleTime: 60_000,
    refetchInterval: autoRefresh ? 60_000 : false,
    refetchIntervalInBackground: false,
    retry: false,
    meta: { errorToast: false, errorRedirect: false },
  })
}
