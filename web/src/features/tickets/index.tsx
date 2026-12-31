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
import {
  Navigate,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { useSearchPage } from '@/hooks/use-editor-page'
import { canManageTickets } from '@/lib/admin-permissions'
import { useAuthStore } from '@/stores/auth-store'

import { useTicketClient, type Ticket, type TicketScope } from './api'
import { TicketComposer } from './ticket-composer'
import { TicketDetail } from './ticket-detail'
import { TicketList } from './ticket-list'

export function Tickets(props: { scope: TicketScope; id?: number }) {
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.auth.user)
  const client = useTicketClient(props.scope)
  const cache = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const creating = useSearch({
    strict: false,
    select: (search) => search.compose === true,
  })
  const { openPage, closePage } = useSearchPage('compose')
  const setCreating = (open: boolean) => {
    if (open) openPage({ compose: true })
    else closePage()
  }
  const allowed = props.scope !== 'admin' || canManageTickets(user)
  useEffect(() => {
    if (!allowed) {
      cache.removeQueries({ queryKey: ['tickets', user?.id, 'admin'] })
    }
  }, [allowed, cache, user?.id])
  if (!allowed) return <Navigate to='/403' replace />
  if (props.id) {
    return (
      <TicketDetail
        key={`${user?.id}:${props.scope}:${props.id}`}
        client={client}
        id={props.id}
      />
    )
  }
  const openCreate = () => setCreating(true)
  return (
    <SectionPageLayout>
      <SectionPageLayout.Title>
        {typeof props.scope === 'number'
          ? t('Team tickets')
          : t({ self: 'My tickets', admin: 'Ticket management' }[props.scope])}
      </SectionPageLayout.Title>
      {props.scope !== 'admin' && (
        <SectionPageLayout.Actions>
          <Button onClick={openCreate}>
            <Plus />
            {t('Create ticket')}
          </Button>
        </SectionPageLayout.Actions>
      )}
      <SectionPageLayout.Content>
        <TicketList
          key={`${user?.id}:${props.scope}`}
          client={client}
          onCreate={openCreate}
        />
        {creating && props.scope !== 'admin' && (
          <Dialog
            page
            open
            onOpenChange={setCreating}
            title={t('Create ticket')}
            description={t(
              'Describe the issue so support can help. Do not include passwords or API keys.'
            )}
          >
            <TicketComposer
              key={`${user?.id}:${props.scope}`}
              creating
              submit={async (data) => {
                const source = router.state.location.state.__TSR_key
                const result = await client.request<Ticket>('', {
                  method: 'post',
                  data,
                })
                void client.refresh()
                return { source, id: result.id }
              }}
              onSubmitted={({ source, id }) => {
                if (router.state.location.state.__TSR_key !== source) return
                void navigate({
                  ...client.route,
                  search: { ticket: id },
                  replace: true,
                  ignoreBlocker: true,
                })
              }}
            />
          </Dialog>
        )}
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
