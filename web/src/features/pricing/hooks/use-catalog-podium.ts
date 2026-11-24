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
import { useMemo } from 'react'

import { useRankings } from '@/features/rankings/hooks/use-rankings'
import { getModuleAccessFromStatus } from '@/lib/nav-modules'
import { statusQueryOptions } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import type { CatalogPodium, PodiumRank, PricingModel } from '../types'

export function useCatalogPodium(models: PricingModel[]): CatalogPodium {
  // The branding hook can show a persisted placeholder. Only a confirmed
  // status response may enable the request or expose cached rankings.
  const { data: status, fetchStatus, isError } = useQuery(statusQueryOptions)
  const signedIn = useAuthStore((state) => Boolean(state.auth.user))
  const access = getModuleAccessFromStatus(status ?? null, 'rankings')
  const enabled = Boolean(
    status &&
    fetchStatus === 'idle' &&
    !isError &&
    access.enabled &&
    (!access.requireAuth || signedIn)
  )
  const rankings = useRankings('week', { enabled, optional: true })
  // Disabled observers can still see cached data. Gate display as well as fetching.
  const rows =
    enabled && !rankings.isError ? rankings.data?.data?.models : undefined

  return useMemo(() => {
    const podium = new Map<string, PodiumRank>()
    for (const { rank, model_name } of rows ?? []) {
      if (rank !== 1 && rank !== 2 && rank !== 3) continue
      if (models.some((model) => model.model_name === model_name)) {
        podium.set(model_name, rank)
      }
    }
    return podium
  }, [models, rows])
}
