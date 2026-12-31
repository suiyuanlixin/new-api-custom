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
import { Delete02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  Image as ImageIcon,
  MessageSquare,
  LockKeyhole,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { ImagePreviewDialog } from '@/components/image-preview-dialog'
import { SectionPageLayout } from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { formatTimestamp } from '@/lib/format'
import { getServerErrorStatus } from '@/lib/server-error-message'

import { ticketQueryOptions, type TicketClient, type TicketThread } from './api'
import { TicketComposer } from './ticket-composer'
import { TicketDeleteDialog } from './ticket-delete-dialog'
import { TicketStatusBadge } from './ticket-list'

function Screenshot(props: {
  client: TicketClient
  ticket: number
  attachment: number
  close: () => void
}) {
  const { t } = useTranslation()
  const [url, setUrl] = useState('')
  const q = useQuery({
    ...ticketQueryOptions,
    queryKey: [...props.client.key, 'image', props.ticket, props.attachment],
    queryFn: ({ signal }) =>
      props.client.request<Blob>(
        `/${props.ticket}/attachments/${props.attachment}`,
        { responseType: 'blob', signal }
      ),
  })
  const blob = q.isSuccess && q.isFetchedAfterMount ? q.data : undefined
  useEffect(() => {
    if (!blob) return
    const objectUrl = URL.createObjectURL(blob)
    // Synchronize the browser-owned URL, which is revoked when its blob changes.
    // eslint-disable-next-line react/set-state-in-effect
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [blob])
  if (!blob || !url) {
    return (
      <Dialog
        page
        open
        onOpenChange={(v) => {
          if (!v) props.close()
        }}
        title={t('Image Preview')}
      >
        {q.isError ? (
          <ErrorState onRetry={() => void q.refetch()} />
        ) : (
          <LoadingState />
        )}
      </Dialog>
    )
  }
  return (
    <ImagePreviewDialog
      open
      imageUrl={url}
      alt={t('Ticket screenshot')}
      description={t('Ticket screenshot')}
      onOpenChange={(v) => {
        if (!v) props.close()
      }}
    />
  )
}

export function TicketDetail({
  client,
  id,
}: {
  client: TicketClient
  id: number
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const [closing, setClosing] = useState(false)
  const [attachment, setAttachment] = useState<number>()
  const admin = client.scope === 'admin'
  const thread = useInfiniteQuery({
    ...ticketQueryOptions,
    queryKey: [...client.key, 'thread', id],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      client.request<TicketThread>(`/${id}`, {
        signal,
        params: pageParam ? { before: pageParam } : undefined,
      }),
    getNextPageParam: (page) => page.next_before,
  })
  const close = useMutation({
    mutationFn: () => client.request(`/${id}/close`, { method: 'post' }),
    onSuccess: () => {
      setClosing(false)
      void client.refresh()
    },
  })
  const pages =
    thread.isSuccess && thread.isFetchedAfterMount
      ? thread.data.pages
      : undefined
  const ticket = pages?.[0]?.ticket
  const customerLabel = admin ? ticket?.username : t('Me')
  return (
    <SectionPageLayout>
      <SectionPageLayout.Breadcrumb>
        <Link
          {...client.route}
          className='text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-sm'
        >
          <ArrowLeft className='size-4' />
          {admin ? t('Ticket management') : t('My tickets')}
        </Link>
      </SectionPageLayout.Breadcrumb>
      <SectionPageLayout.Title>
        {ticket ? `#${id} · ${ticket.title}` : t('Ticket details')}
      </SectionPageLayout.Title>
      {ticket && (admin || ticket.status !== 'closed') && (
        <SectionPageLayout.Actions>
          {ticket.status !== 'closed' && (
            <Button
              variant='outline'
              size='sm'
              onClick={() => setClosing(true)}
            >
              <LockKeyhole />
              {t('Close ticket')}
            </Button>
          )}
          {admin && (
            <Button
              variant='destructive'
              size='sm'
              onClick={() => setDeleting(true)}
            >
              <HugeiconsIcon
                icon={Delete02Icon}
                aria-hidden='true'
                data-icon='inline-start'
              />
              {t('Delete ticket')}
            </Button>
          )}
        </SectionPageLayout.Actions>
      )}
      <SectionPageLayout.Content>
        {!pages && !thread.isError && <LoadingState />}
        {thread.isError && <ErrorState onRetry={() => void thread.refetch()} />}
        {pages && ticket && (
          <div className='mx-auto max-w-4xl space-y-5'>
            <div className='bg-card rounded-panel text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 p-4 text-sm'>
              <TicketStatusBadge status={ticket.status} />
              {admin && (
                <span>
                  {t('Submitted by')}: {ticket.username}
                </span>
              )}
              <span>
                {t('Last updated')}: {formatTimestamp(ticket.updated_at)}
              </span>
            </div>
            {thread.hasNextPage && (
              <Button
                size='sm'
                variant='outline'
                disabled={thread.isFetchingNextPage}
                onClick={() => void thread.fetchNextPage()}
              >
                {t('Load earlier messages')}
              </Button>
            )}
            <ol className='space-y-3' aria-label={t('Conversation')}>
              {[...pages]
                .reverse()
                .flatMap((page) => page.messages)
                .map((m) => (
                  <li
                    key={m.id}
                    className={
                      m.staff
                        ? 'bg-accent rounded-panel space-y-2 p-4'
                        : 'bg-card rounded-panel space-y-2 p-4'
                    }
                  >
                    <div className='flex flex-wrap items-center gap-2'>
                      <MessageSquare
                        aria-hidden
                        className='text-muted-foreground size-4'
                      />
                      <strong className='text-sm'>
                        {m.staff ? t('Support agent') : customerLabel}
                      </strong>
                      <time
                        dateTime={new Date(m.created_at * 1000).toISOString()}
                        className='text-muted-foreground text-xs'
                      >
                        {formatTimestamp(m.created_at)}
                      </time>
                    </div>
                    {m.body && (
                      <p className='text-sm leading-6 wrap-anywhere whitespace-pre-wrap'>
                        {m.body}
                      </p>
                    )}
                    {m.attachments.length > 0 && (
                      <div className='flex flex-wrap gap-2'>
                        {m.attachments.map((a, i) => (
                          <Button
                            key={a.id}
                            variant='outline'
                            size='sm'
                            onClick={() => setAttachment(a.id)}
                          >
                            <ImageIcon />
                            {t('Screenshot {{number}}', { number: i + 1 })}
                          </Button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
            </ol>
            {ticket.status === 'closed' ? (
              <p className='bg-muted rounded-tile text-muted-foreground p-3 text-sm'>
                {t('This ticket is closed.')}
              </p>
            ) : (
              <TicketComposer
                submit={async (data) => {
                  try {
                    await client.request(`/${id}/replies`, {
                      method: 'post',
                      data,
                    })
                  } catch (error) {
                    if (getServerErrorStatus(error) === 409) {
                      void client.refresh()
                    }
                    throw error
                  }
                  void client.refresh()
                }}
              />
            )}
          </div>
        )}
        {admin && deleting && ticket && (
          <TicketDeleteDialog
            client={client}
            tickets={[ticket]}
            onClose={() => setDeleting(false)}
            onDeleted={() => {
              void navigate({ ...client.route, search: { ticket: undefined } })
            }}
          />
        )}
        {closing && (
          <ConfirmDialog
            open
            onOpenChange={setClosing}
            title={t('Close ticket')}
            desc={t(
              'The conversation will be kept, but no more replies can be sent.'
            )}
            confirmText={t('Close ticket')}
            isLoading={close.isPending}
            handleConfirm={() => close.mutate()}
          />
        )}
        {attachment !== undefined && (
          <Screenshot
            key={attachment}
            client={client}
            ticket={id}
            attachment={attachment}
            close={() => setAttachment(undefined)}
          />
        )}
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
