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

import { Tickets } from '@/features/tickets'
import { ticketSearch } from '@/features/tickets/api'
import { canManageTickets } from '@/lib/admin-permissions'
import { useAuthStore } from '@/stores/auth-store'

export const Route = createFileRoute('/_authenticated/manage-tickets/')({
  beforeLoad: () => {
    if (!canManageTickets(useAuthStore.getState().auth.user)) {
      throw redirect({ to: '/403' })
    }
  },
  validateSearch: ticketSearch,
  component: ManagedTickets,
})
function ManagedTickets() {
  return <Tickets scope='admin' id={Route.useSearch().ticket} />
}
