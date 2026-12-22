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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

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
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest'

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

function mockMobileViewport(width = 390) {
  const listeners = new Set<() => void>()
  vi.stubGlobal('innerWidth', width)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches:
      query.includes('prefers-reduced-motion') ||
      (query === '(width < 24rem)' && width < 384) ||
      (query.includes('max-width') && width < 768) ||
      (query.includes('min-width') && width >= 1024),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn((_type: string, listener: () => void) => {
      listeners.add(listener)
    }),
    removeEventListener: vi.fn((_type: string, listener: () => void) => {
      listeners.delete(listener)
    }),
    dispatchEvent: vi.fn(),
  }))
  return (nextWidth: number) => {
    width = nextWidth
    vi.stubGlobal('innerWidth', width)
    act(() => {
      for (const listener of listeners) listener()
    })
  }
}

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
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: {
      success: true,
      data: url === '/api/option/model_pricing/issues' ? [] : '',
    },
  }))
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

async function renderConsole(
  publicPage = false,
  fixedContent = false,
  initialPath = '/keys',
  withNotifications = false
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {
    HeaderNavModules: { home: true, console: true, docs: true, about: true },
    announcements_enabled: withNotifications,
    announcements: withNotifications
      ? Array.from({ length: 24 }, (_, index) => ({
          id: index + 1,
          content:
            index === 0
              ? 'Timeline entry remains available.'
              : `Timeline entry ${index + 1} remains available.`,
        }))
      : [],
  })
  client.setQueryData(['notice'], {
    success: true,
    data: withNotifications ? 'A platform notice is available.' : '',
  })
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
  const flow = createRoute({
    getParentRoute: () => root,
    path: '/dashboard/flow',
    component: () => <p>Flow analytics content</p>,
  })
  const settings = createRoute({
    getParentRoute: () => root,
    path: '/system-settings',
    component: () => <p>Settings content</p>,
  })
  const router = createRouter({
    routeTree: root.addChildren([keys, profile, settings, flow]),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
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
  const content: Record<string, string> = {
    '/system-settings': 'Settings content',
    '/dashboard/flow': 'Flow analytics content',
  }
  await screen.findByText(content[initialPath] ?? 'Key management content')
  return router
}

it('marks the analytics entry as current when opening a flow report directly', async () => {
  mockMobileViewport(1280)
  await renderConsole(false, false, '/dashboard/flow')
  const nav = screen.getByRole('navigation', { name: 'Console' })
  const workbench = within(nav).getByRole('group', { name: 'Workbench' })
  expect(
    within(workbench).getByRole('link', { name: 'Usage Analytics' })
  ).toHaveAttribute('aria-current', 'page')
  expect(
    within(workbench).getByRole('link', { name: 'Overview' })
  ).not.toHaveAttribute('aria-current')
})

it('omits empty management groups for non-admin accounts', async () => {
  mockMobileViewport(1280)
  useAuthStore.getState().auth.setUser({ id: 2, username: 'member', role: 1 })
  await renderConsole()
  const nav = screen.getByRole('navigation', { name: 'Console' })
  expect(within(nav).getByRole('group', { name: 'Logs' })).toBeVisible()
  expect(
    within(nav).queryByRole('group', { name: 'Gateway Management' })
  ).toBeNull()
  expect(
    within(nav).queryByRole('group', { name: 'Users & Operations' })
  ).toBeNull()
  expect(
    within(nav).queryByRole('group', { name: 'System Management' })
  ).toBeNull()
})

it('pairs the compact site name with a stable 28px masthead logo', async () => {
  useSystemConfigStore.getState().setLoading(true)
  await renderConsole(true)
  const home = within(screen.getByRole('banner')).getByRole('link', {
    name: 'New API',
  })
  expect(home.querySelector('[data-slot=skeleton]')).toHaveClass('size-7')

  act(() => useSystemConfigStore.getState().setLoading(false))
  const logo = within(home).getByAltText('')
  expect(logo).toHaveClass('size-7', 'object-contain')
  expect(logo).not.toHaveClass('h-masthead-icon')
  expect(within(home).getByText('New API')).toHaveClass(
    'font-display',
    'text-sm',
    'tracking-tight',
    'truncate'
  )
})

it('uses a sidebar title and documentation search field while exposing only the shared header actions', async () => {
  await renderConsole()
  expect(screen.getByRole('heading', { name: 'Console' })).toBeVisible()
  const search = screen.getByRole('button', { name: 'Search console' })
  expect(search.closest('[data-slot=card-header]')).toHaveClass('px-3')
  expect(search.closest('[data-slot=card]')).toContainElement(
    screen.getByRole('heading', { name: 'Console' })
  )
  expect(search).toHaveClass('h-11', 'border-b', 'rounded-none')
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

it.each([true, false])(
  'never displays or fetches release information from the admin header (public layout: %s)',
  async (publicPage) => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]))
    vi.stubGlobal('fetch', fetchMock)
    await renderConsole(publicPage)
    const header = screen.getByRole('banner')
    expect(header).not.toHaveTextContent('Unknown version')

    const version = 'v1.2.3+custom-build'
    await act(async () => {
      clients[0].setQueryData<Record<string, unknown>>(
        ['status'],
        (status) => ({
          ...status,
          version,
        })
      )
    })
    expect(header).not.toHaveTextContent(version)
    expect(
      within(header).queryByRole('button', { name: /updates?|version/i })
    ).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContainEqual(
      expect.stringContaining('/releases')
    )
  }
)

it('reserves the document scrollbar gutter so short and scrolling routes align the masthead', () => {
  const html = readFileSync(
    resolve(import.meta.dirname, '../../../../index.html'),
    'utf8'
  )
  const { documentElement } = new DOMParser().parseFromString(html, 'text/html')
  expect(documentElement.classList).toContain('scrollbar-gutter-stable')
})

it('shows the full-width header surface only when the document scrolls, not the sidebar or table', async () => {
  await renderConsole()
  const header = screen.getByRole('banner')
  const content = screen.getByText('Key management content').parentElement
  const sidebar = document.querySelector('[data-sidebar=content]')
  if (!content || !sidebar) {
    throw new Error('Expected page and sidebar viewports')
  }
  expect(header).toHaveClass('bg-transparent', 'border-transparent')
  fireEvent.scroll(sidebar, { target: { scrollTop: 100 } })
  fireEvent.scroll(content, { target: { scrollLeft: 100, scrollTop: 0 } })
  fireEvent.scroll(content, { target: { scrollTop: 80 } })
  expect(header).toHaveClass('bg-transparent')
  vi.stubGlobal('scrollY', 1)
  fireEvent.scroll(window)
  expect(header).toHaveClass('inset-x-0', 'bg-paper', 'border-b', 'border-rule')
  fireEvent.scroll(sidebar, { target: { scrollTop: 0 } })
  expect(header).toHaveClass('bg-paper')
  vi.stubGlobal('scrollY', 0)
  fireEvent.scroll(window)
  expect(header).toHaveClass('bg-transparent', 'border-transparent')
})

it.each([390, 800, 1280])(
  'keeps one notification panel open and interactive at %ipx',
  async (width) => {
    mockMobileViewport(width)
    await renderConsole(false, false, '/keys', true)
    const user = userEvent.setup()
    const header = screen.getByRole('banner')
    const notificationButtons = within(header).getAllByRole('button', {
      name: 'Notifications',
    })
    await user.click(notificationButtons[0])

    const panel = await screen.findByRole('dialog', {
      name: 'System Announcements',
    })
    expect(
      screen.getAllByRole('dialog', { name: 'System Announcements' })
    ).toHaveLength(1)
    expect(panel).toHaveClass('overflow-y-auto')
    fireEvent.scroll(panel, { target: { scrollTop: 180 } })
    expect(panel).toBeVisible()

    await user.click(within(panel).getByRole('tab', { name: 'Timeline' }))
    expect(
      within(panel).getByRole('tab', { name: 'Timeline' })
    ).toHaveAttribute('aria-selected', 'true')
    expect(
      within(panel).getByText('Timeline entry remains available.')
    ).toBeVisible()
    expect(
      screen.getAllByRole('dialog', { name: 'System Announcements' })
    ).toHaveLength(1)

    const viewport = panel.querySelector('[data-slot=scroll-area-viewport]')
    expect(viewport).not.toBeNull()
    if (viewport) fireEvent.scroll(viewport, { target: { scrollTop: 120 } })
    expect(panel).toBeVisible()
  }
)

it.each([false, true])(
  'keeps page title, actions, content and pagination in document flow with fixedContent=%s',
  async (fixedContent) => {
    await renderConsole(false, fixedContent)
    const title = screen.getByRole('heading', { name: 'API Keys' })
    const page = title.closest('[data-slot=console-page]')
    const body = screen.getByText('Key management content').parentElement
    expect(page).not.toHaveClass('overflow-hidden')
    expect(page).not.toHaveClass('overflow-auto')
    expect(body).not.toHaveClass('overflow-auto')
    if (fixedContent) expect(body).toHaveClass('overflow-hidden')
    else expect(body).not.toHaveClass('overflow-hidden')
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
      'top-(--page-top)',
      'self-start'
    )
  }
)

it('keeps a fixed table page above the screen bottom as the page scrolls and resizes', async () => {
  let pageTop = 140
  vi.stubGlobal('innerHeight', 900)
  const originalBounds = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.dataset.slot === 'console-page') {
        return new DOMRect(0, pageTop, 1200, 0)
      }
      return originalBounds.call(this)
    }
  )
  await renderConsole(false, true)
  const page = screen
    .getByRole('heading', { name: 'API Keys' })
    .closest('[data-slot=console-page]')
  const workspace = document.querySelector<HTMLElement>(
    '[data-slot=console-workspace]'
  )
  if (!workspace) throw new Error('Expected console workspace')
  workspace.style.paddingBottom = '20px'
  fireEvent.resize(window)
  await waitFor(() => expect(page).toHaveStyle({ height: '740px' }))

  // The title may scroll out above the viewport; the bottom stays reachable.
  pageTop = -40
  fireEvent.scroll(window)
  await waitFor(() => expect(page).toHaveStyle({ height: '880px' }))
  expect(page).not.toHaveClass('overflow-hidden')

  pageTop = 140
  vi.stubGlobal('innerHeight', 800)
  fireEvent.resize(window)
  await waitFor(() => expect(page).toHaveStyle({ height: '640px' }))
})

it('lets ordinary content pages grow naturally without a fixed table height', async () => {
  await renderConsole()
  const page = screen
    .getByRole('heading', { name: 'API Keys' })
    .closest<HTMLElement>('[data-slot=console-page]')
  expect(page?.style.height).toBe('')
})

it('fits the table page to the visible area when the mobile keyboard changes the viewport', async () => {
  mockMobileViewport()
  const viewport = Object.assign(new EventTarget(), {
    offsetTop: 20,
    height: 500,
  })
  vi.stubGlobal('visualViewport', viewport)
  const originalBounds = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.dataset.slot === 'console-page') {
        return new DOMRect(0, 260, 358, 0)
      }
      return originalBounds.call(this)
    }
  )
  await renderConsole(false, true)
  const page = screen
    .getByRole('heading', { name: 'API Keys' })
    .closest('[data-slot=console-page]')
  expect(page).toHaveStyle({ height: '260px' })
  viewport.height = 700
  viewport.dispatchEvent(new Event('resize'))
  await waitFor(() => expect(page).toHaveStyle({ height: '460px' }))
  viewport.height = 280
  viewport.dispatchEvent(new Event('resize'))
  await waitFor(() => expect(page).toHaveStyle({ height: '144px' }))
})

it('keeps the public navigation aligned on restored scroll and when returning to the top', async () => {
  vi.stubGlobal('scrollY', 80)
  await renderConsole(true)
  const header = screen.getByRole('banner')
  const docs = within(header).getByRole('link', { name: 'Docs' })
  expect(header.firstElementChild).toHaveClass('max-w-7xl')
  expect(header).toHaveClass('fixed', 'top-0', 'h-16', 'bg-paper')
  docs.focus()
  vi.stubGlobal('scrollY', 0)
  fireEvent.scroll(window)
  expect(header.firstElementChild).toHaveClass('max-w-7xl')
  expect(header).toHaveClass('fixed', 'top-0', 'h-16', 'bg-transparent')
  expect(docs).toHaveFocus()
})

it('identifies Console as the current section on nested pages in both versions of the masthead', async () => {
  mockMobileViewport()
  await renderConsole()
  const header = within(screen.getByRole('banner'))
  expect(header.getByRole('link', { name: 'Console' })).toHaveAttribute(
    'aria-current',
    'location'
  )
  expect(header.getByRole('link', { name: 'Home' })).not.toHaveAttribute(
    'aria-current'
  )
  const toggle = header.getByRole('button', { name: 'Toggle navigation menu' })
  await userEvent.setup().click(toggle)
  const panel = document.querySelector<HTMLElement>(
    `[id="${toggle.getAttribute('aria-controls')}"]`
  )
  if (!panel) throw new Error('Missing mobile navigation')
  const navigation = within(panel).getByRole('navigation', {
    name: 'Header navigation',
  })
  const consoleLink = within(within(navigation).getByRole('list')).getByRole(
    'link',
    {
      name: 'Console',
    }
  )
  const links = within(navigation).getAllByRole('link')
  expect(consoleLink).toHaveAttribute('href', '/dashboard')
  expect(
    links.filter((link) => link.getAttribute('href') === '/dashboard')
  ).toEqual([consoleLink])
  expect(consoleLink).toHaveAttribute('aria-current', 'location')
  expect(
    within(navigation).queryByRole('link', { name: 'Go to Dashboard' })
  ).not.toBeInTheDocument()
  expect(within(panel).getByRole('link', { name: 'Home' })).not.toHaveAttribute(
    'aria-current'
  )
  expect(navigation).toBeVisible()
})

it.each([320, 375])(
  'keeps narrow-screen preferences usable inside the navigation menu at %ipx',
  async (width) => {
    mockMobileViewport(width)
    await renderConsole()
    const user = userEvent.setup()
    const header = within(screen.getByRole('banner'))
    expect(
      header.queryByRole('button', { name: 'Toggle theme' })
    ).not.toBeInTheDocument()
    const toggle = header.getByRole('button', {
      name: 'Toggle navigation menu',
    })
    await user.click(toggle)
    const menu = within(
      header.getByRole('navigation', { name: 'Header navigation' })
    )
    expect(menu.getByRole('button', { name: 'Change language' })).toBeVisible()
    const theme = menu.getByRole('button', { name: 'Toggle theme' })
    await user.click(theme)
    const dark = await screen.findByRole('menuitemradio', { name: 'Dark' })
    await user.keyboard('{ArrowDown}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(dark).not.toBeInTheDocument())
    expect(theme).toHaveFocus()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
  }
)

it('keeps guest navigation in configured order above the sign-in action', async () => {
  mockMobileViewport()
  useAuthStore.getState().auth.setUser(null)
  await renderConsole(true)
  const user = userEvent.setup()
  const toggle = screen.getByRole('button', { name: 'Toggle navigation menu' })
  const desktopSections = within(
    screen.getByRole('group', { name: 'Header navigation' })
  ).getAllByRole('link')
  await user.click(toggle)
  const menu = screen.getByRole('navigation', { name: 'Header navigation' })
  const sections = within(within(menu).getByRole('list')).getAllByRole('link')
  expect(sections.map((link) => link.getAttribute('href'))).toEqual(
    desktopSections.map((link) => link.getAttribute('href'))
  )
  const signIn = within(menu).getByRole('link', { name: 'Sign in' })
  expect(signIn).toHaveAttribute('href', '/sign-in')
  expect(within(menu).getAllByRole('link').at(-1)).toBe(signIn)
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

it.each(['/keys', '/system-settings'])(
  'centers the collapsed menu icons in the narrow console sidebar on %s',
  async (initialPath) => {
    await renderConsole(false, false, initialPath)
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Toggle sidebar' }))
    const sidebar = document.querySelector('[data-slot=sidebar]')
    expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    // A 32px menu button needs 6px on either side of the 44px compact rail.
    const menuContainers = sidebar?.querySelectorAll(
      '[data-sidebar=group], [data-sidebar=header]'
    )
    expect(menuContainers?.length).toBeGreaterThan(0)
    menuContainers?.forEach((container) => {
      expect(container).toHaveClass('group-data-[collapsible=icon]:px-1.5')
    })
    sidebar
      ?.querySelectorAll('[data-sidebar=menu-button]')
      .forEach((button) => {
        expect(button).toHaveClass('group-data-[collapsible=icon]:size-8!')
      })
  }
)

it('uses a centered content frame and inline floating sidebar despite old layout preferences', async () => {
  document.cookie = 'layout_variant=sidebar; path=/'
  document.cookie = 'layout_collapsible=none; path=/'
  await renderConsole()
  const content = document.querySelector('[data-slot=sidebar-inset]')
  expect(content).toHaveClass('mx-0', 'max-w-none', 'min-w-0')
  const workspace = document.querySelector('[data-slot=console-workspace]')
  expect(workspace).toHaveClass(
    'mx-auto',
    'max-w-[1800px]',
    'page-gutter',
    'justify-center',
    'pt-(--page-top)',
    'gap-4'
  )
  const title = screen.getByRole('heading', { name: 'API Keys' })
  const masthead = title.closest('[data-slot=page-masthead]')
  expect(masthead).toBe(
    title.closest('[data-slot=console-page]')?.firstElementChild
  )
  expect(masthead).toHaveClass('editorial-masthead')
  expect(masthead?.closest('[data-slot=card]')).toBeNull()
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
    screen.getAllByRole('menuitemradio').map((item) => item.textContent?.trim())
  ).toEqual(['Light', 'Dark', 'System'])
  await user.click(screen.getByRole('menuitemradio', { name: 'Dark' }))
  await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
  await waitFor(() =>
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  )
  await user.click(screen.getAllByRole('button', { name: 'Toggle theme' })[0])
  expect(
    screen.getByRole('menuitemradio', { checked: true })
  ).toHaveTextContent('Dark')
  await user.keyboard('{Escape}')
  expect(
    screen.queryByRole('button', { name: 'Open theme settings' })
  ).not.toBeInTheDocument()
})

it.each([390, 720])(
  'keeps the mobile console search visible and aligns the title and content at %ipx',
  async (width) => {
    mockMobileViewport(width)
    await renderConsole()
    const user = userEvent.setup()
    const card = screen
      .getByRole('heading', { name: 'Console' })
      .closest('[data-slot=card]')
    const search = screen.getByRole('button', { name: 'Search console' })
    expect(card).toContainElement(search)
    expect(card).toHaveClass('py-2')
    expect(search).toHaveClass('size-9')
    expect(search).not.toHaveClass('w-full', 'h-11')
    const toggle = screen.getByRole('button', { name: 'Toggle sidebar' })
    expect(search.parentElement).toContainElement(toggle)
    expect(search.parentElement).toHaveClass('flex', 'shrink-0', 'gap-1')
    expect(search.parentElement?.parentElement).toHaveClass(
      'flex-row',
      'justify-between'
    )
    expect(
      card?.parentElement?.querySelectorAll('[data-slot=card]')
    ).toHaveLength(1)
    expect(document.querySelector('[data-slot=console-workspace]')).toHaveClass(
      'page-gutter'
    )
    expect(
      document.querySelector('[data-slot=console-workspace]')
    ).not.toHaveClass('sm:px-5')
    const title = screen.getByRole('heading', { name: 'API Keys' })
    expect(
      title.closest('[data-slot=console-page]')?.firstElementChild
    ).toHaveClass('px-0')
    expect(
      screen.getByText('Key management content').parentElement
    ).toHaveClass('px-0')
    expect(screen.getByText('Page 1 of 2')).toHaveClass('px-0')
    await user.click(search)
    const dialog = await screen.findByRole('dialog', { name: 'Search console' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(search).toHaveFocus()
  }
)

it('closes the mobile directory when resized to a desktop sidebar', async () => {
  const resize = mockMobileViewport(390)
  await renderConsole()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }))
  const dialog = await screen.findByRole('dialog', { name: 'Sidebar' })
  resize(1280)
  await waitFor(() => expect(dialog).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: 'Search console' })).toHaveClass(
    'h-11'
  )
  expect(document.querySelector('[data-sidebar=content]')).toBeInTheDocument()
  resize(390)
  expect(
    screen.getByRole('button', { name: 'Toggle sidebar' })
  ).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('keeps the public page full width with the console top offset and mobile gutter', async () => {
  mockMobileViewport(720)
  await renderConsole(true)
  const publicMain = screen.getByRole('main')
  expect(publicMain).toContainElement(
    screen.getByText('Key management content')
  )
  expect(publicMain).toHaveClass('page-gutter', 'max-md:max-w-none')
  expect(publicMain?.parentElement).toHaveClass('pt-(--page-top)')
})

it.each([true, false])(
  'offers one keyboard skip target with public=%s',
  async (publicPage) => {
    await renderConsole(publicPage)
    const main = screen.getByRole('main')
    const skip = screen.getByRole('link', { name: 'Skip to Main' })
    const user = userEvent.setup()
    await user.tab()
    expect(skip).toHaveFocus()
    expect(skip).toHaveAttribute('href', `#${main.id}`)
    expect(main).toHaveAttribute('tabindex', '-1')
  }
)

it('keeps closed mobile navigation out of the tab order and releases the page on desktop', async () => {
  const resize = mockMobileViewport()
  await renderConsole(true)
  const user = userEvent.setup()
  const header = screen.getByRole('banner')
  const toggle = screen.getByRole('button', { name: 'Toggle navigation menu' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  const panel = document.querySelector<HTMLElement>(
    `[id="${toggle.getAttribute('aria-controls')}"]`
  )
  if (!panel) throw new Error('The menu toggle must identify its panel')
  expect(panel).toHaveAttribute('inert')
  await user.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(header).toHaveClass('bg-paper', 'border-rule')
  expect(panel).not.toHaveAttribute('inert')
  await user.tab()
  expect(within(panel).getAllByRole('link')[0]).toHaveFocus()
  await user.keyboard('{Escape}')
  expect(panel).toHaveAttribute('inert')
  expect(header).toHaveClass('bg-transparent', 'border-transparent')
  expect(toggle).toHaveFocus()
  await user.click(toggle)
  await user.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(toggle).toHaveFocus()
  await user.click(toggle)
  resize(1280)
  expect(document.body.style.overflow).not.toBe('hidden')
  resize(390)
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(panel).toHaveAttribute('inert')
})

it.each([390, 720])(
  'opens a scrollable mobile directory dialog beside search and closes it on navigation at %ipx',
  async (width) => {
    mockMobileViewport(width)
    const router = await renderConsole()
    const user = userEvent.setup()
    const pageSearch = screen.getByRole('button', { name: 'Search console' })
    const toggle = screen.getByRole('button', { name: 'Toggle sidebar' })
    expect(screen.getAllByRole('heading', { name: 'Console' })).toHaveLength(1)
    expect(
      screen.getAllByRole('button', { name: 'Search console' })
    ).toHaveLength(1)
    expect(toggle).toHaveClass('size-9')
    expect(toggle.querySelector('svg')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-haspopup', 'dialog')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    toggle.focus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const directory = await screen.findByRole('dialog', { name: 'Sidebar' })
    expect(directory).toHaveClass('overflow-y-auto')
    expect(directory).toHaveTextContent('API Keys')
    const navigation = screen.getByRole('navigation', { name: 'Console' })
    expect(navigation).toBeVisible()
    expect(directory).toContainElement(navigation)
    expect(
      toggle.closest('[data-slot=console-workspace]')
    ).not.toContainElement(navigation)
    await user.keyboard('{Control>}k{/Control}')
    const search = await screen.findByRole('dialog', { name: 'Search console' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(search).not.toBeInTheDocument())
    expect(pageSearch).toHaveFocus()
    await user.click(toggle)
    await screen.findByRole('dialog', { name: 'Sidebar' })
    await user.click(
      within(screen.getByRole('navigation', { name: 'Console' })).getByRole(
        'link',
        { name: 'Profile' }
      )
    )
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(toggle).toHaveFocus()
    await user.click(toggle)
    const reopened = await screen.findByRole('dialog', { name: 'Sidebar' })
    expect(
      within(reopened).getByRole('link', { name: 'Profile' })
    ).toHaveAttribute('data-active')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(reopened).not.toBeInTheDocument())
    expect(toggle).toHaveFocus()
    // Navigation does not unregister the persistent page search trigger.
    await user.click(pageSearch)
    const dialog = await screen.findByRole('dialog', { name: 'Search console' })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(pageSearch).toHaveFocus()
  }
)

it.each([320, 390, 1280])(
  'keeps the account icon on the trigger and shows text-only account details at %ipx',
  async (width) => {
    mockMobileViewport(width)
    await renderConsole()
    const header = screen.getByRole('banner')
    for (const trigger of within(header).getAllByRole('button', {
      name: 'Alice',
    })) {
      expect(trigger).toHaveClass('size-8')
      expect(trigger).toHaveTextContent(/^$/)
      expect(trigger.querySelector('svg')).toHaveClass('size-4.5')
      expect(trigger.querySelector('[data-slot=avatar]')).toBeNull()
    }
    const brand = header.querySelector('nav > a[aria-label]')
    expect(brand).toHaveClass('max-lg:flex-1', 'overflow-hidden')
    expect(header.querySelector('[data-slot=masthead-actions]')).toHaveClass(
      'shrink-0'
    )
    await userEvent
      .setup()
      .click(within(header).getAllByRole('button', { name: 'Alice' })[0])
    expect(
      await screen.findByRole('menuitem', { name: 'Profile' })
    ).toBeVisible()
    const menu = screen.getByRole('menu')
    expect(within(menu).getByText('Alice')).toBeVisible()
    expect(within(menu).getByText('Super Admin')).toBeVisible()
    expect(menu.querySelector('[data-slot=avatar]')).toBeNull()
    expect(menu.querySelector('svg:not([role=menuitem] svg)')).toBeNull()
  }
)

it('unmounts the custom console workspace when the user signs out', async () => {
  await renderConsole()
  expect(screen.getByText('Key management content')).toBeVisible()
  expect(document.querySelector('[data-slot=console-workspace]')).toBeVisible()

  act(() => useAuthStore.getState().auth.reset())

  await waitFor(() => {
    expect(screen.queryByText('Key management content')).not.toBeInTheDocument()
    expect(document.querySelector('[data-slot=console-workspace]')).toBeNull()
  })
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
