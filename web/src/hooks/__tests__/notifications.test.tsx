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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it } from 'vitest'

import { useNotificationStore } from '@/stores/notification-store'

import { useNotifications } from '../use-notifications'

const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
})
const status = {
  announcements_enabled: true,
  announcements: [
    { id: 3, content: 'First update' },
    { id: 4, content: 'Second update' },
  ],
}
function renderNotifications() {
  client.setQueryData(['status'], status)
  client.setQueryData(['notice'], { success: true, data: 'Platform notice' })
  return renderHook(useNotifications, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  })
}

afterEach(() => {
  cleanup()
  client.clear()
  useNotificationStore.setState(useNotificationStore.getInitialState(), true)
  useNotificationStore.persist.clearStorage()
})

it('opening the timeline leaves an unseen site notice unread until visited', async () => {
  const { result } = renderNotifications()
  expect(result.current.unreadCount).toBe(3)
  act(() => result.current.openPopover('announcements'))
  await waitFor(() => expect(result.current.unreadAnnouncementsCount).toBe(0))
  expect(result.current.unreadNoticeCount).toBe(1)
  act(() => result.current.setActiveTab('notice'))
  await waitFor(() => expect(result.current.unreadCount).toBe(0))
})

it('reacts to new timeline entries while the notice stays open and marks only the selected tab read', async () => {
  const { result } = renderNotifications()
  act(() => result.current.openPopover('notice'))
  expect(result.current.unreadAnnouncementsCount).toBe(2)
  act(() => result.current.setActiveTab('announcements'))
  await waitFor(() => expect(result.current.unreadCount).toBe(0))
  act(() => result.current.setActiveTab('notice'))
  act(() =>
    client.setQueryData(['status'], {
      ...status,
      announcements: [
        ...status.announcements,
        { id: 5, content: 'New update' },
      ],
    })
  )
  await waitFor(() => expect(result.current.unreadAnnouncementsCount).toBe(1))
  act(() => result.current.setActiveTab('announcements'))
  await waitFor(() =>
    expect(useNotificationStore.getState().readAnnouncementKeys).toContain(
      'id:5'
    )
  )
  expect(result.current.unreadNoticeCount).toBe(0)
  await waitFor(() => expect(result.current.unreadCount).toBe(0))
})
