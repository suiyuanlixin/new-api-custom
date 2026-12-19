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
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'

import type { Ticket, TicketClient } from './api'

export function TicketDeleteDialog(props: {
  client: TicketClient
  tickets: Pick<Ticket, 'id' | 'title'>[]
  onClose: () => void
  onDeleted: () => void
}) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const deletion = useMutation({
    mutationFn: () => {
      if (props.tickets.length === 1) {
        return props.client.request(`/${props.tickets[0].id}`, {
          method: 'delete',
        })
      }
      return props.client.request('/batch/delete', {
        method: 'post',
        data: { ids: props.tickets.map((ticket) => ticket.id) },
      })
    },
    onSuccess: async () => {
      // Cancel in-flight reads before evicting deleted conversations and images.
      await cache.cancelQueries({ queryKey: ['tickets', props.client.userId] })
      const ids = new Set(props.tickets.map((ticket) => ticket.id))
      cache.removeQueries({
        queryKey: ['tickets', props.client.userId],
        predicate: (query) =>
          (query.queryKey[3] === 'thread' || query.queryKey[3] === 'image') &&
          ids.has(query.queryKey[4] as number),
      })
      toast.success(t('Deleted successfully'))
      props.onDeleted()
      void props.client.refresh()
    },
  })
  return (
    <ConfirmDialog
      open
      destructive
      title={
        props.tickets.length === 1
          ? t('Delete ticket')
          : t('Delete selected tickets')
      }
      desc={
        <>
          <p>
            {t(
              'Permanently delete {{count}} ticket(s), including all replies and screenshots? This cannot be undone.',
              { count: props.tickets.length }
            )}
          </p>
          <ul className='mt-2 max-h-40 list-inside list-disc overflow-auto text-sm'>
            {props.tickets.map((ticket) => (
              <li key={ticket.id} className='wrap-anywhere'>
                #{ticket.id} · {ticket.title}
              </li>
            ))}
          </ul>
        </>
      }
      confirmText={t('Delete')}
      isLoading={deletion.isPending}
      onOpenChange={(open) => {
        if (!open && !deletion.isPending) props.onClose()
      }}
      handleConfirm={() => deletion.mutate()}
    />
  )
}
