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

async function renderReader(entry: string) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  client.setQueryData(['status'], {
    announcements_enabled: true,
    announcements: [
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

it('restores the timeline, scroll position and focused action after reading a long announcement', async () => {
  const user = userEvent.setup()
  const router = await renderReader('/notifications?tab=notice')
  expect(await screen.findByText('Platform notice')).toBeVisible()
  await user.click(screen.getByRole('tab', { name: 'Timeline' }))
  const list = await screen.findByRole('tabpanel', { name: 'Timeline' })
  const link = within(list).getAllByRole('link', {
    name: 'Click for details',
  })[0]
  const scroll = link.closest('[data-slot=scroll-area-viewport]')
  assert.isNotNull(scroll)
  fireEvent.scroll(scroll, { target: { scrollTop: 145 } })
  expect(screen.queryByRole('link', { name: 'Read the docs' })).toBeNull()
  await user.click(link)
  expect(
    await screen.findByRole('heading', { name: 'Announcement Details' })
  ).toBeVisible()
  expect(screen.getByRole('link', { name: 'Read the docs' })).toHaveAttribute(
    'rel',
    'noopener noreferrer'
  )
  expect(screen.getByText('New endpoint')).toBeVisible()
  expect(router.state.location.search).toMatchObject({ item: 'id:7' })
  await user.click(screen.getByRole('button', { name: 'Back' }))
  const restored = (
    await screen.findAllByRole('link', { name: 'Click for details' })
  )[0]
  await waitFor(() => expect(restored).toHaveFocus())
  expect(restored.closest('[data-slot=scroll-area-viewport]')?.scrollTop).toBe(
    145
  )
  await user.click(screen.getByRole('button', { name: 'Back' }))
  expect(await screen.findByText('Home page')).toBeVisible()
})

it('a direct detail link only marks the matching entry as read', async () => {
  await renderReader('/notifications?tab=announcements&item=id%3A7')
  expect(
    await screen.findByRole('heading', { name: 'Scheduled maintenance' })
  ).toBeVisible()
  expect(useNotificationStore.getState().readAnnouncementKeys).toEqual(['id:7'])
  expect(useNotificationStore.getState().lastReadNotice).toBe('')
})

it('returns from a removed announcement to the timeline without opening an unrelated entry', async () => {
  const reader = await renderReader(
    '/notifications?tab=announcements&item=id%3A404'
  )
  expect(
    await screen.findByText('This announcement is no longer available.')
  ).toBeVisible()
  expect(useNotificationStore.getState().readAnnouncementKeys).toHaveLength(0)
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() =>
    expect(reader.state.location.href).toBe('/notifications?tab=announcements')
  )
  expect(await screen.findByText('Another entry')).toBeVisible()
})
