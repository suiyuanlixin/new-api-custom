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
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, assert, beforeAll, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import type { NotificationEntry } from '@/lib/notification'
import { Route } from '@/routes/notifications'
import { useNotificationStore } from '@/stores/notification-store'

import { NotificationReader } from '../notification-reader'

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: false } },
})
beforeAll(() => {
  if (typeof HTMLElement.prototype.getAnimations === 'function') return
  HTMLElement.prototype.getAnimations = () => []
  return () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})
afterEach(() => {
  cleanup()
  client.clear()
  useNotificationStore.setState(useNotificationStore.getInitialState(), true)
  useNotificationStore.persist.clearStorage()
  vi.restoreAllMocks()
})

async function renderReader(
  entry: string,
  announcements?: NotificationEntry[]
) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  client.setQueryData(['status'], {
    announcements_enabled: true,
    announcements: announcements ?? [
      {
        id: 7,
        content: `## Scheduled maintenance\n\n${'One line of details.\n'.repeat(12)}[Read the docs](https://example.org/docs)`,
        extra: 'New endpoint',
        type: 'success',
      },
      { id: 8, content: 'Another entry' },
    ],
  })
  client.setQueryData(['notice'], { success: true, data: 'Platform notice' })
  const root = createRootRoute()
  const home = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => <p>Home page</p>,
  })
  const page = createRoute({
    getParentRoute: () => root,
    path: '/notifications',
    validateSearch: Route.options.validateSearch,
    component: NotificationReader,
  })
  const router = createRouter({
    routeTree: root.addChildren([home, page]),
    history: createMemoryHistory({ initialEntries: [entry] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )
  return router
}

it('keeps long entries readable in the timeline and goes directly back home', async () => {
  const user = userEvent.setup()
  const router = await renderReader('/notifications?tab=notice')
  expect(await screen.findByText('Platform notice')).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'Timeline' }))
  const list = await screen.findByRole('list', { name: 'Timeline' })
  const scroll = list.closest('[data-slot=scroll-area-viewport]')
  assert.isNotNull(scroll)
  fireEvent.scroll(scroll, { target: { scrollTop: 145 } })
  const feed = within(list)
  expect(
    feed.getByRole('heading', { name: 'Scheduled maintenance' })
  ).toBeVisible()
  expect(feed.getByRole('link', { name: 'Read the docs' })).toHaveAttribute(
    'rel',
    'noopener noreferrer'
  )
  expect(feed.getAllByRole('link')).toHaveLength(1)
  expect(feed.getByText('New endpoint')).toBeVisible()
  expect(feed.getByText('Another entry')).toBeVisible()
  expect(router.state.location.href).toBe('/notifications?tab=announcements')
  await user.click(screen.getByRole('button', { name: 'Back' }))
  expect(await screen.findByText('Home page')).toBeVisible()
})

it('keeps older announcements readable without counting them as new notifications', async () => {
  const recent = Array.from({ length: 20 }, (_, index) => ({
    id: index + 2,
    content: `Recent update ${index + 1}`,
  }))
  await renderReader('/notifications?tab=notice', [
    ...recent,
    { id: 1, content: '## Original release' },
  ])
  const tab = await screen.findByRole('tab', { name: 'Timeline' })
  expect(tab).toHaveTextContent('20')
  await userEvent.click(tab)
  const feed = within(await screen.findByRole('list', { name: 'Timeline' }))
  expect(feed.getAllByRole('listitem')).toHaveLength(21)
  expect(feed.getByRole('heading', { name: 'Original release' })).toBeVisible()
  await waitFor(() => expect(tab).not.toHaveTextContent('20'))
  expect(useNotificationStore.getState().readAnnouncementKeys).not.toContain(
    'id:1'
  )
})

it.each([7, 404])(
  'shows the complete timeline for a legacy link to item %i',
  async (id) => {
    await renderReader(`/notifications?tab=announcements&item=id%3A${id}`)
    const list = await screen.findByRole('list', { name: 'Timeline' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(
      screen.getByRole('heading', { name: 'Notification center' })
    ).toBeVisible()
    await waitFor(() =>
      expect(useNotificationStore.getState().readAnnouncementKeys).toEqual([
        'id:7',
        'id:8',
      ])
    )
    expect(useNotificationStore.getState().lastReadNotice).toBe('')
  }
)
