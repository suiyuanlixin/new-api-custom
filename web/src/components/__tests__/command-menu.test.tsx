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
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest'

import { SearchProvider } from '@/context/search-provider'
import { ROLE } from '@/lib/roles'
import { STATUS_QUERY_KEY } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'

import { CommandMenu } from '../command-menu'
import { Search } from '../search'

const adminEntries = ['Channels', 'Model Catalog', 'Users', 'Redemption Codes']
const superAdminEntries = [
  'System Info',
  'Plugins',
  'Request processing',
  'System Settings',
]

// jsdom lacks the Web Animations API the menu's scroll area waits on.
const getAnimationsDescriptor = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getAnimations'
)

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  })
})

afterAll(() => {
  if (getAnimationsDescriptor) {
    Object.defineProperty(
      HTMLElement.prototype,
      'getAnimations',
      getAnimationsDescriptor
    )
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})

afterEach(() => {
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  window.localStorage.clear()
})

async function searchEntriesFor(role: number, sidebarModulesAdmin = '') {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'alice', role })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(STATUS_QUERY_KEY, {
    SidebarModulesAdmin: sidebarModulesAdmin,
  })
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <SearchProvider>
          <Search />
          <CommandMenu />
        </SearchProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/dashboard/overview'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  await userEvent.click(
    await screen.findByRole('button', { name: 'Search console' })
  )
  const options = await screen.findAllByRole('option')
  return options.map((option) => option.textContent)
}

test('regular users only find their own console pages in search', async () => {
  const entries = await searchEntriesFor(ROLE.USER)

  expect(entries).toEqual(
    expect.arrayContaining(['API Keys', 'Usage Logs', 'Wallet', 'Profile'])
  )
  for (const entry of [...adminEntries, ...superAdminEntries]) {
    expect(entries).not.toContain(entry)
  }
})

test('aligns search input edges and result content with the title using roomier dialog insets', async () => {
  await searchEntriesFor(ROLE.USER)
  const dialog = screen.getByRole('dialog', { name: 'Search console' })
  expect(dialog).toHaveClass('px-4', 'sm:px-5')
  expect(
    within(dialog)
      .getByRole('heading', { name: 'Search console' })
      .closest('[data-slot=dialog-header]')
  ).toHaveClass('px-1')
  const command = dialog.querySelector('[data-slot=command]')
  expect(command).toHaveAttribute('data-layout', 'search-dialog')
  expect(command).toHaveClass(
    'p-0',
    '[&_[data-slot=command-input-wrapper]]:px-2',
    '[&_[data-slot=command-group]]:px-0'
  )
  for (const option of within(dialog).getAllByRole('option')) {
    expect(option).toHaveClass('px-2')
  }
  const group = dialog.querySelector('[data-slot=command-group]')
  expect(group).toHaveClass('**:[[cmdk-group-heading]]:px-2')
})

test('admins find admin pages in search but not super admin pages', async () => {
  const entries = await searchEntriesFor(ROLE.ADMIN)

  expect(entries).toEqual(expect.arrayContaining(adminEntries))
  for (const entry of superAdminEntries) {
    expect(entries).not.toContain(entry)
  }
})

test('keeps the active result on a ruled row when navigating search by keyboard', async () => {
  await searchEntriesFor(ROLE.USER)
  const dialog = screen.getByRole('dialog', { name: 'Search console' })
  const input = within(dialog).getByRole('combobox')
  const options = within(dialog).getAllByRole('option')
  expect(dialog).toHaveClass('rounded-control')
  expect(input.closest('[data-slot=input-group]')).toHaveClass(
    'editorial-field'
  )
  const first = within(dialog).getByRole('option', { selected: true })
  await userEvent.keyboard('{ArrowDown}')
  const next = within(dialog).getByRole('option', { selected: true })
  expect(next).not.toBe(first)
  expect(input).toHaveAttribute('aria-activedescendant', next.id)
  expect(first).toHaveAttribute('aria-selected', 'false')
  for (const option of options) expect(option).toHaveClass('rounded-none')
})

test('super admins find Request processing right after Plugins', async () => {
  const entries = await searchEntriesFor(ROLE.SUPER_ADMIN)

  expect(entries).toEqual(expect.arrayContaining(superAdminEntries))
  expect(entries.indexOf('Request processing')).toBe(
    entries.indexOf('Plugins') + 1
  )
})

test('pages hidden in the sidebar settings stay out of search', async () => {
  const entries = await searchEntriesFor(
    ROLE.USER,
    JSON.stringify({ personal: { enabled: true, topup: false } })
  )

  expect(entries).not.toContain('Wallet')
  expect(entries).toContain('Profile')
})
