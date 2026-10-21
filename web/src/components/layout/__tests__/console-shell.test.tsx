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
  Outlet,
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
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { DirectionProvider } from '@/context/direction-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { AuthenticatedLayout } from '../components/authenticated-layout'
import { PageFooterPortal } from '../components/page-footer'
import { PublicLayout } from '../components/public-layout'
import { SectionPageLayout } from '../components/section-page-layout'

const clients: QueryClient[] = []

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('scrollY', 0)
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'alice',
    display_name: 'Alice',
    role: 100,
  })
  useSystemConfigStore.getState().setLoading(false)
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: '' } })
})

afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  useAuthStore.getState().auth.reset()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.classList.remove('light', 'dark')
  document.cookie = 'layout_variant=; max-age=0; path=/'
  document.cookie = 'layout_collapsible=; max-age=0; path=/'
  document.cookie = 'sidebar_state=; max-age=0; path=/'
})

async function renderConsole(publicPage = false, fixedContent = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {
    HeaderNavModules: { home: true, console: true, docs: true, about: true },
  })
  client.setQueryData(['notice'], { success: true, data: '' })
  clients.push(client)
  const root = createRootRoute({
    component: publicPage
      ? () => (
          <PublicLayout>
            <Outlet />
          </PublicLayout>
        )
      : AuthenticatedLayout,
  })
  const keys = createRoute({
    getParentRoute: () => root,
    path: '/keys',
    component: () => (
      <SectionPageLayout fixedContent={fixedContent}>
        <SectionPageLayout.Title>API Keys</SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          <button type='button'>Save changes</button>
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <p>Key management content</p>
          <PageFooterPortal>Page 1 of 2</PageFooterPortal>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    ),
  })
  const profile = createRoute({
    getParentRoute: () => root,
    path: '/profile',
    component: () => <p>Profile content</p>,
  })
  const router = createRouter({
    routeTree: root.addChildren([keys, profile]),
    history: createMemoryHistory({ initialEntries: ['/keys'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <DirectionProvider>
        <ThemeProvider defaultTheme='light'>
          <RouterProvider router={router} />
        </ThemeProvider>
      </DirectionProvider>
    </QueryClientProvider>
  )
  await screen.findByText('Key management content')
  return router
}

it('uses a sidebar title and documentation search field while exposing only the shared header actions', async () => {
  await renderConsole()
  expect(screen.getByRole('heading', { name: 'Console' })).toBeVisible()
  const search = screen.getByRole('button', { name: 'Search console' })
  expect(search.closest('[data-slot=card]')).toContainElement(
    screen.getByRole('heading', { name: 'Console' })
  )
  expect(search).toHaveClass('h-11', 'rounded-xl')
  const header = screen.getByRole('banner')
  expect(header.firstElementChild).toHaveClass('max-w-7xl')
  expect(header.firstElementChild).not.toHaveClass('max-w-[100rem]')
  expect(
    within(header).queryByRole('button', { name: 'Toggle sidebar' })
  ).not.toBeInTheDocument()
  expect(within(header).getByRole('link', { name: 'Docs' })).toBeVisible()
  expect(
    within(header).getAllByRole('button', { name: 'Toggle theme' }).length
  ).toBeGreaterThan(0)
  expect(
    within(header).getAllByRole('button', { name: 'Change language' }).length
  ).toBeGreaterThan(0)
  expect(
    screen.queryByRole('button', { name: 'Open theme settings' })
  ).not.toBeInTheDocument()
})

it('shrinks the shared header with the document flow and ignores independent sidebar or table scrolling', async () => {
  await renderConsole()
  const header = screen.getByRole('banner')
  const nav = within(header).getByRole('navigation')
  const content = screen.getByText('Key management content').parentElement
  const sidebar = document.querySelector('[data-sidebar=content]')
  if (!content || !sidebar) {
    throw new Error('Expected page and sidebar viewports')
  }
  expect(nav).toHaveClass('h-16')
  fireEvent.scroll(sidebar, { target: { scrollTop: 100 } })
  expect(nav).toHaveClass('h-16')
  fireEvent.scroll(content, { target: { scrollLeft: 100, scrollTop: 0 } })
  expect(nav).toHaveClass('h-16')
  fireEvent.scroll(content, { target: { scrollTop: 80 } })
  expect(nav).toHaveClass('h-16')
  vi.stubGlobal('scrollY', 80)
  fireEvent.scroll(window)
  expect(nav).toHaveClass('h-12', 'rounded-2xl')
  expect(header.firstElementChild).toHaveClass('max-w-[52rem]')
  fireEvent.scroll(sidebar, { target: { scrollTop: 0 } })
  expect(nav).toHaveClass('h-12')
  vi.stubGlobal('scrollY', 20)
  fireEvent.scroll(window)
  expect(nav).toHaveClass('h-16')
})

it.each([false, true])(
  'keeps page title, actions, content and pagination in document flow with fixedContent=%s',
  async (fixedContent) => {
    await renderConsole(false, fixedContent)
    const title = screen.getByRole('heading', { name: 'API Keys' })
    const page = title.closest('main')
    const body = screen.getByText('Key management content').parentElement
    expect(page).not.toHaveClass('overflow-hidden')
    expect(page).not.toHaveClass('overflow-auto')
    expect(body).not.toHaveClass('overflow-auto')
    expect(body).not.toHaveClass('overflow-hidden')
    expect(page).toContainElement(
      screen.getByRole('button', { name: 'Save changes' })
    )
    expect(page).toContainElement(screen.getByText('Page 1 of 2'))
    expect(
      document.querySelector('[data-slot=sidebar-wrapper]')
    ).not.toHaveClass('h-svh')
    expect(
      document.querySelector('[data-slot=sidebar-wrapper]')
    ).not.toHaveClass('overflow-hidden')
    expect(document.querySelector('[data-slot=sidebar-inset]')).not.toHaveClass(
      'overflow-hidden'
    )
    expect(document.querySelector('[data-slot=sidebar]')).toHaveClass(
      'sticky',
      'top-24',
      'self-start'
    )
  }
)

it('preserves the public header shrink behavior when the browser window scrolls', async () => {
  await renderConsole(true)
  const header = screen.getByRole('banner')
  const nav = within(header).getByRole('navigation')
  expect(header.firstElementChild).toHaveClass('max-w-7xl')
  expect(nav).toHaveClass('h-16')
  vi.stubGlobal('scrollY', 80)
  fireEvent.scroll(window)
  expect(nav).toHaveClass('h-12', 'rounded-2xl')
  expect(header.firstElementChild).toHaveClass('max-w-[52rem]')
  vi.stubGlobal('scrollY', 0)
  fireEvent.scroll(window)
  expect(nav).toHaveClass('h-16')
})

it('collapses and expands the console sidebar from its own title card', async () => {
  await renderConsole()
  const user = userEvent.setup()
  const toggle = screen.getByRole('button', { name: 'Toggle sidebar' })
  const search = screen.getByRole('button', { name: 'Search console' })
  expect(search.closest('[data-slot=card]')).toContainElement(toggle)
  await user.click(toggle)
  expect(
    screen.queryByRole('heading', { name: 'Console' })
  ).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Search console' })).toBeVisible()
  await user.click(toggle)
  expect(screen.getByRole('heading', { name: 'Console' })).toBeVisible()
})

it('uses a centered content frame and inline floating sidebar despite old layout preferences', async () => {
  document.cookie = 'layout_variant=sidebar; path=/'
  document.cookie = 'layout_collapsible=none; path=/'
  await renderConsole()
  const content = document.querySelector('[data-slot=sidebar-inset]')
  expect(content).toHaveClass('mx-0', 'max-w-7xl', 'min-w-0')
  const workspace = document.querySelector('[data-slot=console-workspace]')
  expect(workspace).toHaveClass(
    'mx-auto',
    'max-w-[100rem]',
    'justify-center',
    'gap-4'
  )
  const sidebar = document.querySelector('[data-slot=sidebar-container]')
  expect(sidebar).toHaveAttribute('data-position', 'inline')
  expect(document.querySelector('[data-slot=sidebar]')).toHaveAttribute(
    'data-variant',
    'floating'
  )
})

it('opens the docs-style search dialog with Ctrl+K and navigates with the keyboard', async () => {
  const router = await renderConsole()
  const user = userEvent.setup()
  await user.keyboard('{Control>}k{/Control}')
  const dialog = await screen.findByRole('dialog', { name: 'Search console' })
  expect(dialog).toHaveClass('sm:max-w-xl')
  const input = within(dialog).getByRole('combobox', { name: 'Search console' })
  await user.type(input, 'Profile')
  await user.keyboard('{Enter}')
  await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('offers light, dark and system appearance without reopening the customization drawer', async () => {
  await renderConsole()
  const user = userEvent.setup()
  await user.click(screen.getAllByRole('button', { name: 'Toggle theme' })[0])
  expect(
    screen.getAllByRole('menuitem').map((item) => item.textContent?.trim())
  ).toEqual(['Light', 'Dark', 'System'])
  await user.click(screen.getByRole('menuitem', { name: 'Dark' }))
  await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
  expect(
    screen.queryByRole('button', { name: 'Open theme settings' })
  ).not.toBeInTheDocument()
})

it('hands off the mobile sidebar to search and closes navigation after selecting a page', async () => {
  vi.stubGlobal('innerWidth', 390)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
  const router = await renderConsole()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }))
  let sidebar = await screen.findByRole('dialog', { name: 'Sidebar' })
  expect(
    within(sidebar).getByRole('heading', { name: 'Console' })
  ).toBeVisible()
  await user.click(
    within(sidebar).getByRole('button', { name: 'Search console' })
  )
  const search = await screen.findByRole('dialog', { name: 'Search console' })
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Sidebar' })
    ).not.toBeInTheDocument()
  )
  await user.keyboard('{Escape}')
  await waitFor(() => expect(search).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Toggle sidebar' })).toHaveFocus()
  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }))
  sidebar = await screen.findByRole('dialog', { name: 'Sidebar' })
  await user.click(within(sidebar).getByRole('link', { name: 'Profile' }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )
})

it('keeps keyboard search open, reports no matches, and resets the query when reopened', async () => {
  await renderConsole()
  const user = userEvent.setup()
  await user.keyboard('{Control>}k{/Control}')
  let dialog = await screen.findByRole('dialog', { name: 'Search console' })
  await user.keyboard('{Control>}k{/Control}')
  expect(dialog).toBeVisible()
  await user.type(
    within(dialog).getByRole('combobox', { name: 'Search console' }),
    'no-such-console-page'
  )
  expect(within(dialog).getByText('No results found.')).toBeVisible()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(dialog).not.toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Search console' }))
  dialog = await screen.findByRole('dialog', { name: 'Search console' })
  expect(
    within(dialog).getByRole('combobox', { name: 'Search console' })
  ).toHaveValue('')
  await user.keyboard('{Escape}')
  await waitFor(() => expect(dialog).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Search console' })).toHaveFocus()
})
