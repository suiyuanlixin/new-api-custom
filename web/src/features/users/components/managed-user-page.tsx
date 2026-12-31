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
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { getUser } from '../api'
import { isUserDeleted } from '../constants'
import type { User } from '../types'

// The user detail endpoint enforces the acting admin's target permissions.
// Never trust a list row or query parameter as the account to manage.
export function ManagedUserPage(props: {
  userId: number
  title: string
  onOpenChange: (next: boolean) => void
  children: (user: User) => ReactNode
}) {
  const { t } = useTranslation()
  const viewerId = useAuthStore((s) => s.auth.user?.id)
  const { userId } = props
  const detail = useQuery({
    queryKey: ['user-editor', viewerId, userId],
    queryFn: async () => {
      const record = requireServerSuccess(await getUser(userId)).data
      if (!record || record.id !== userId || isUserDeleted(record)) {
        throw new Error('Failed to load')
      }
      return record
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
    meta: { errorToast: false },
  })
  if (!detail.data || detail.isError) {
    return (
      <Dialog page open onOpenChange={props.onOpenChange} title={props.title}>
        {detail.isError ? (
          <ErrorState
            title={t('Failed to load')}
            onRetry={() => void detail.refetch()}
          />
        ) : (
          <LoadingState />
        )}
      </Dialog>
    )
  }

  return props.children(detail.data)
}
