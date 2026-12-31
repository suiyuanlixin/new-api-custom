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
import { createFileRoute, redirect } from '@tanstack/react-router'
import z from 'zod'

import { RequestProcessing } from '@/features/request-processing'
import { useSearchPage } from '@/hooks/use-editor-page'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/request-processing/')({
  beforeLoad: () => {
    const { auth } = useAuthStore.getState()
    if (auth.user?.role !== ROLE.SUPER_ADMIN) throw redirect({ to: '/403' })
  },
  validateSearch: z.object({
    instance: z.string().min(1).max(256).optional().catch(undefined),
    violation: z.number().int().positive().optional().catch(undefined),
  }),
  component: RequestProcessingRoute,
})

function RequestProcessingRoute() {
  const { instance, violation } = Route.useSearch()
  const { openPage, closePage } = useSearchPage('instance')
  const details = useSearchPage('violation')
  return (
    <RequestProcessing
      editor={violation ? null : (instance ?? null)}
      violation={violation ?? null}
      onEditorChange={(id) => {
        if (id) openPage({ instance: id })
        else closePage()
      }}
      onViolationChange={(id) => {
        if (id) details.openPage({ violation: id })
        else details.closePage()
      }}
    />
  )
}
