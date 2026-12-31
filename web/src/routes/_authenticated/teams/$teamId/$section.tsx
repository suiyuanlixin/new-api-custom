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
import { createFileRoute } from '@tanstack/react-router'
import z from 'zod'

import { apiKeySearchSchema } from '@/features/keys/search'
import { TeamConsole } from '@/features/teams/console'
import { ticketSearch } from '@/features/tickets/api'
import { usageLogsSearchSchema } from '@/features/usage-logs/search'

export const Route = createFileRoute('/_authenticated/teams/$teamId/$section')({
  validateSearch: ticketSearch.extend({
    show_history: z.literal(true).optional().catch(undefined),
    team: z.literal('new').optional().catch(undefined),
    member: z.number().int().positive().optional().catch(undefined),
    ...usageLogsSearchSchema.shape,
    ...apiKeySearchSchema.shape,
  }),
  component: Page,
})
function Page() {
  const { teamId, section } = Route.useParams()
  const { ticket } = Route.useSearch()
  return (
    <TeamConsole
      key={`${teamId}:${section}`}
      id={Number(teamId)}
      section={section}
      ticket={ticket}
    />
  )
}
