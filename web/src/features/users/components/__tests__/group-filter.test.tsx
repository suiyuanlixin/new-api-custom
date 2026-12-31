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
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import { api } from '@/lib/api'
import { Route as UsersRoute } from '@/routes/_authenticated/users/index'
import { useAuthStore } from '@/stores/auth-store'

import { Users } from '../../index'

const clients: QueryClient[] = []
const premiumSearchUrl =
  '/api/user/search?keyword=&group=premium&p=1&page_size=20'

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  localStorage.clear()
  useAuthStore.getState().auth.setUser({ id: 1, username: 'admin', role: 100 })
})

afterEach(() => {
  clients.splice(0).forEach((client) => client.clear())
  localStorage.clear()
  useAuthStore.getState().auth.reset()
})

async function renderUsers(initialEntry = '/users/') {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/verify/methods') {
      return {
        data: {
          success: true,
          data: {
            scope: 'admin.user.binding.clear',
            methods: [{ method: '2fa', available: true }],
            oauth_providers: [],
            password_encryption_enabled: false,
          },
        },
      }
    }
    if (
      url === '/api/user/2/oauth/bindings' ||
      url.startsWith('/api/subscription/admin/')
    ) {
      return { data: { success: true, data: [] } }
    }
    if (url === '/api/status') return { data: { success: true, data: {} } }
    if (url === '/api/authz/catalog') {
      return { data: { success: true, data: { resources: [], roles: [] } } }
    }
    if (url === '/api/user/2') {
      return {
        data: {
          success: true,
          data: {
            id: 2,
            username: 'premium-user',
            email: 'managed@example.com',
            display_name: 'Fresh record',
            role: 1,
            status: 1,
            quota: 0,
            group: 'premium',
          },
        },
      }
    }
    if (url === '/api/user/7') return { data: { success: false } }
    if (url === '/api/user/8') {
      return {
        data: { success: true, data: { id: 42, username: 'different-user' } },
      }
    }
    if (url === '/api/group/') {
      return { data: { success: true, data: ['default', 'image', 'premium'] } }
    }
    return {
      data: {
        success: true,
        data: {
          items: [
            {
              id: 2,
              username: 'premium-user',
              display_name: '',
              role: 1,
              status: 1,
              quota: 0,
              used_quota: 0,
              request_count: 0,
              group: 'premium',
            },
          ],
          total: 1,
        },
      },
    }
  })
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const users = createRoute({
    getParentRoute: () => auth,
    path: 'users/',
    validateSearch: UsersRoute.options.validateSearch,
    component: () => (
      <TooltipProvider>
        <Users />
      </TooltipProvider>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([users])]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  clients.push(client)
  client.setQueryData(['status'], {})
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  await screen.findByText('premium-user')
  return { get, router }
}

it('keeps user row actions available without offering an empty bulk selection', async () => {
  await renderUsers()
  const table = within(screen.getByRole('table'))
  expect(
    table.queryAllByRole('checkbox', { name: /Select all|Select row/ })
  ).toHaveLength(0)
  expect(table.getByRole('button', { name: 'Open menu' })).toBeEnabled()
})

it.each([
  ['Manage Bindings', 'bindings', 'Account Binding Management'],
  ['Manage Subscriptions', 'subscriptions', 'User Subscription Management'],
])(
  'opens %s by user ID, keeping the list on Back',
  async (action, panel, title) => {
    const { router } = await renderUsers('/users/?group=%5B%22premium%22%5D')
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: action }))
    const page = await screen.findByRole('dialog', { name: title })
    expect(page).toHaveAttribute('data-workspace-page')
    expect(await within(page).findByText('premium-user (ID: 2)')).toBeVisible()
    expect(router.state.location.search).toEqual({
      panel,
      userId: 2,
      group: ['premium'],
    })
    await userEvent.click(within(page).getByRole('button', { name: 'Back' }))
    await waitFor(() =>
      expect(router.state.location.search).toEqual({ group: ['premium'] })
    )
  }
)

it('restores bindings for a specific user without disclosing binding values in the URL', async () => {
  const { router } = await renderUsers('/users/?panel=bindings&userId=2')
  expect(await screen.findByText('managed@example.com')).toBeVisible()
  expect(router.state.location.search).toEqual({ panel: 'bindings', userId: 2 })
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(router.state.location.search).toEqual({}))
})

it('returns from a direct subscription link after loading its verified account', async () => {
  const { router, get } = await renderUsers(
    '/users/?panel=subscriptions&userId=2'
  )
  const page = await screen.findByRole('dialog', {
    name: 'User Subscription Management',
  })
  await within(page).findByText('No subscription records')
  expect(get).toHaveBeenCalledWith(
    '/api/subscription/admin/users/2/subscriptions'
  )
  await userEvent.click(within(page).getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(router.state.location.search).toEqual({}))
})

it.each([7, 8])(
  'never requests subscriptions if access is denied or the selected user %s does not match',
  async (userId) => {
    const { get } = await renderUsers(
      `/users/?panel=subscriptions&userId=${userId}`
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load')
    expect(get).not.toHaveBeenCalledWith(
      expect.stringMatching(/^\/api\/subscription\/admin/)
    )
  }
)

it('drops the active unbind challenge on browser Back', async () => {
  const { router } = await renderUsers()
  const del = vi.spyOn(api, 'delete')
  await userEvent.click(screen.getByRole('button', { name: 'Open menu' }))
  await userEvent.click(
    await screen.findByRole('menuitem', { name: 'Manage Bindings' })
  )
  await userEvent.click(
    await screen.findByRole('button', { name: 'Unbind Email' })
  )
  await userEvent.click(
    await screen.findByRole('button', { name: 'Confirm Unbind' })
  )
  await screen.findByLabelText('Authenticator code or backup code')
  await act(async () => router.history.back())
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(del).not.toHaveBeenCalled()
  expect(router.state.location.search).toEqual({})
})

it('opens a user from a filtered list and restores the filter with Back', async () => {
  const { router } = await renderUsers('/users/?group=%5B%22premium%22%5D')
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
  expect(await screen.findByDisplayValue('Fresh record')).toBeVisible()
  expect(router.state.location.search).toMatchObject({
    group: ['premium'],
    editor: 2,
  })
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() =>
    expect(router.state.location.search).toEqual({ group: ['premium'] })
  )
})

it('loads user creation directly without carrying the password in history', async () => {
  const { router } = await renderUsers('/users/?editor=new')
  await userEvent.type(await screen.findByLabelText('Password'), 'form draft')
  expect(router.state.location.search).toEqual({ editor: 'new' })
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(router.state.location.search).toEqual({}))
})

it('never offers creation or submission for an unavailable user link', async () => {
  await renderUsers('/users/?editor=7')
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load')
  expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull()
})

it('keeps unsaved user changes after a nested quota adjustment', async () => {
  const { get } = await renderUsers('/users/?editor=2')
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })
  const name = await screen.findByDisplayValue('Fresh record')
  await userEvent.type(name, ' draft')
  await userEvent.click(screen.getByRole('button', { name: 'Adjust Quota' }))
  const adjustment = within(
    await screen.findByRole('dialog', { name: 'Adjust Quota' })
  )
  await userEvent.type(adjustment.getByRole('spinbutton'), '1')
  await userEvent.click(adjustment.getByRole('button', { name: 'Confirm' }))
  await waitFor(() =>
    expect(
      get.mock.calls.filter(([path]) => path === '/api/user/2')
    ).toHaveLength(2)
  )
  expect(name).toHaveValue('Fresh record draft')
  expect(post).toHaveBeenCalledWith(
    '/api/user/manage',
    expect.objectContaining({ id: 2, mode: 'add' })
  )
})

// The User Group column header is a sort menu with the same name; the
// filter chip is the one that opens a dialog.
function getGroupFilterTrigger() {
  const trigger = screen
    .getAllByRole('button', { name: /^User Group/ })
    .find((button) => button.getAttribute('aria-haspopup') === 'dialog')
  expect(trigger).toBeDefined()
  return trigger as HTMLElement
}

it('searches only the selected user group and lists all users again after the filter is cleared', async () => {
  const user = userEvent.setup()
  const { get, router } = await renderUsers()
  expect(get).toHaveBeenCalledWith('/api/user/', {
    params: { p: 1, page_size: 20 },
  })

  await user.click(getGroupFilterTrigger())
  await user.click(await screen.findByRole('option', { name: /^premium/ }))

  await waitFor(() => expect(get).toHaveBeenLastCalledWith(premiumSearchUrl))
  expect(router.state.location.search).toMatchObject({ group: ['premium'] })
  expect(getGroupFilterTrigger()).toHaveTextContent('premium')

  await user.click(screen.getByRole('option', { name: 'Clear filters' }))

  await waitFor(() =>
    expect(get).toHaveBeenLastCalledWith('/api/user/', {
      params: { p: 1, page_size: 20 },
    })
  )
  expect(router.state.location.search).not.toHaveProperty('group')
})

it('shows and searches a user group named like a translated unit key verbatim', async () => {
  i18next.addResourceBundle('en', 'translation', { image: '张' }, true, true)
  onTestFinished(() => {
    i18next.removeResourceBundle('en', 'translation')
    i18next.addResourceBundle('en', 'translation', {})
  })
  const user = userEvent.setup()
  const { get } = await renderUsers()

  await user.click(getGroupFilterTrigger())
  const option = await screen.findByRole('option', { name: /^image/ })
  expect(within(option).getByTitle('image')).toHaveTextContent('image')
  await user.click(option)

  await waitFor(() =>
    expect(get).toHaveBeenLastCalledWith(
      '/api/user/search?keyword=&group=image&p=1&page_size=20'
    )
  )
  expect(getGroupFilterTrigger()).toHaveTextContent('image')
  expect(screen.queryByText('张')).not.toBeInTheDocument()
})

it('counts and clears a saved mobile user filter without requiring a second search', async () => {
  const matchMedia = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...matchMedia(query),
    matches: query === '(max-width: 640px)',
  }))
  const { router } = await renderUsers('/users/?group=%5B%22premium%22%5D')
  const toggle = screen.getByRole('button', { name: /^Filters/ })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(toggle).toHaveTextContent('1')
  expect(screen.getByText('User Group')).toHaveClass('text-xs', 'wrap-anywhere')
  await userEvent.click(screen.getByRole('button', { name: 'Reset' }))
  await waitFor(() =>
    expect(router.state.location.search).not.toHaveProperty('group')
  )
  expect(toggle).not.toHaveTextContent('1')
})

it('restores the user group filter from the page URL on load', async () => {
  const { get } = await renderUsers('/users/?group=%5B%22premium%22%5D')

  expect(get).toHaveBeenCalledWith(premiumSearchUrl)
  expect(get).not.toHaveBeenCalledWith('/api/user/', expect.anything())
  expect(getGroupFilterTrigger()).toHaveTextContent('premium')
})
