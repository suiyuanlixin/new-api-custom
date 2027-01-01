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
  useLocation,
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
import { ChannelStatus } from '@/features/channel-status'
import { SettingsPage } from '@/features/system-settings/components/settings-page'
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

function mockMobileViewport(width = 390, reducedMotion = true) {
  const listeners = new Set<() => void>()
  vi.stubGlobal('innerWidth', width)
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches:
      (reducedMotion && query.includes('prefers-reduced-motion')) ||
      (query.includes('max-width') &&
        width <= Number(query.match(/max-width:\s*(\d+)/)?.[1])) ||
      (query.includes('max-height') &&
        window.innerHeight <=
          Number(query.match(/max-height:\s*(\d+)/)?.[1])) ||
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
  return (nextWidth: number, nextHeight = window.innerHeight) => {
    width = nextWidth
    vi.stubGlobal('innerWidth', width)
    vi.stubGlobal('innerHeight', nextHeight)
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
    HeaderNavModules: {
      channelStatus: { enabled: true, requireAuth: true },
      home: true,
      console: true,
      docs: true,
      about: true,
    },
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
  client.setQueryData(['system-options'], { success: true, data: [] })
  client.setQueryData(['uptime-status'], [])
  client.setQueryData(['pricing'], { success: true, data: [], vendors: [] })
  clients.push(client)
  const root = createRootRoute({
    component: publicPage
      ? () => (
          <PublicLayout>
            <Outlet />
          </PublicLayout>
        )
      : () =>
          useLocation().pathname === '/channel-status' ? (
            <Outlet />
          ) : (
            <AuthenticatedLayout />
          ),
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
  const editor = createRoute({
    getParentRoute: () => root,
    path: '/channels/new',
    component: () => <div>Key management content</div>,
  })
  const profile = createRoute({
    getParentRoute: () => root,
    path: '/profile',
    component: () => <p>Profile content</p>,
  })
  const settings = createRoute({
    getParentRoute: () => root,
    path: '/system-settings',
    component: () => (
      <SettingsPage
        routePath='/system-settings'
        defaultSection='general'
        defaultSettings={{}}
        getSectionMeta={() => ({ titleKey: 'System info', fixedContent })}
        getSectionContent={() => <p>Settings content</p>}
      />
    ),
  })
  const channelStatus = createRoute({
    getParentRoute: () => root,
    path: '/channel-status',
    component: () => (
      <PublicLayout showMainContainer={false}>
        <div
          id='content'
          className='@container/content mx-auto w-full max-w-7xl px-4 pt-20 md:pt-24'
        >
          <ChannelStatus />
        </div>
      </PublicLayout>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren([
      keys,
      profile,
      settings,
      channelStatus,
      editor,
    ]),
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
  if (initialPath === '/channel-status') {
    await screen.findByRole('heading', { name: 'Channel status' })
  } else {
    await screen.findByText(
      initialPath === '/system-settings'
        ? 'Settings content'
        : 'Key management content'
    )
  }
  return router
}

it('opens a channel status deep link in the centered header layout and restores the console on return', async () => {
  const router = await renderConsole(false, false, '/channel-status')
  const header = screen.getByRole('banner')
  expect(header.firstElementChild).toHaveClass('max-w-7xl')
  expect(
    within(header).getByRole('link', { name: 'Channel status' })
  ).toHaveClass('bg-accent')
  expect(within(header).getByRole('link', { name: 'Console' })).not.toHaveClass(
    'bg-accent'
  )
  expect(screen.getByRole('main').closest('#content')).toHaveClass(
    'mx-auto',
    'max-w-7xl',
    '@container/content',
    'px-4',
    'pt-20',
    'md:pt-24'
  )
  expect(
    screen.queryByRole('button', { name: 'Search console' })
  ).not.toBeInTheDocument()
  await act(() => router.navigate({ to: '/keys' }))
  expect(
    await screen.findByRole('button', { name: 'Search console' })
  ).toBeVisible()
})

it('moves the header highlight from the previous side across public and console pages', async () => {
  mockMobileViewport(1280, false)
  const router = await renderConsole()
  const headerLink = (name: string) =>
    within(screen.getByRole('banner')).getByRole('link', { name })
  expect(headerLink('Console')).not.toHaveAttribute('data-nav-from')

  await userEvent.setup().click(headerLink('Channel status'))
  await screen.findByRole('heading', { name: 'Channel status' })
  expect(headerLink('Channel status')).toHaveAttribute('data-nav-from', 'start')
  expect(headerLink('Console')).not.toHaveAttribute('data-nav-from')

  await act(() => router.history.back())
  await screen.findByText('Key management content')
  expect(headerLink('Console')).toHaveAttribute('data-nav-from', 'end')
})

it.each([false, true])(
  'keeps sidebar selection and keyboard focus in sync when moving down and back up (reduced motion=%s)',
  async (reducedMotion) => {
    mockMobileViewport(1280, reducedMotion)
    const router = await renderConsole()
    const navigation = within(
      screen.getByRole('navigation', { name: 'Console' })
    )
    const keys = navigation.getByRole('link', { name: 'API Keys' })
    const profile = navigation.getByRole('link', { name: 'Profile' })
    expect(keys).not.toHaveAttribute('data-nav-from')

    profile.focus()
    await userEvent.setup().keyboard('{Enter}')
    await screen.findByText('Profile content')
    expect(profile).toHaveFocus()
    expect(profile).toHaveAttribute('aria-current', 'page')
    expect(keys).not.toHaveAttribute('data-active')
    expect(profile).not.toHaveAttribute('data-nav-from')
    expect(keys).not.toHaveAttribute('aria-current')

    await act(() => router.history.back())
    await screen.findByText('Key management content')
    expect(keys).toHaveAttribute('aria-current', 'page')
    expect(profile).not.toHaveAttribute('data-nav-from')
    expect(keys).not.toHaveAttribute('data-nav-from')
    expect(profile).not.toHaveAttribute('aria-current')
    expect(navigation.getAllByRole('link', { current: 'page' })).toHaveLength(1)
  }
)

it('moves site links into the console scroll area on short screens and restores the separate footer on rotation', async () => {
  const resize = mockMobileViewport()
  await renderConsole()
  const user = userEvent.setup()
  const trigger = screen.getByRole('button', { name: 'Toggle sidebar' })
  trigger.focus()
  await user.keyboard('{Enter}')
  const menu = await screen.findByRole('dialog', { name: 'Sidebar' })
  const navigation = within(menu).getByRole('navigation', { name: 'Console' })
  const scroll = navigation.closest('[data-slot=dialog-scroll]')
  expect(scroll).toHaveClass('overflow-y-auto')
  const profile = within(navigation).getByRole('link', { name: 'Profile' })
  profile.focus()
  resize(640, 320)
  expect(profile).toHaveFocus()
  const docs = within(menu).getByRole('link', { name: 'Docs' })
  expect(scroll).toContainElement(docs)
  expect(navigation).toAppearBefore(docs)
  expect(menu.querySelector('[data-slot=dialog-footer]')).toBeNull()
  resize(390, 844)
  expect(menu.querySelector('[data-slot=dialog-footer]')).toContainElement(
    within(menu).getByRole('link', { name: 'Docs' })
  )
  resize(620, 270)
  const status = within(menu).getByRole('link', { name: 'Channel status' })
  expect(scroll).toContainElement(status)
  status.focus()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(trigger).toHaveFocus())
  await user.keyboard('{Enter}')
  const reopened = await screen.findByRole('dialog', { name: 'Sidebar' })
  within(reopened).getByRole('link', { name: 'Channel status' }).focus()
  await user.keyboard('{Enter}')
  expect(
    await screen.findByRole('heading', { name: 'Channel status' })
  ).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('opens channel status from the mobile header without leaving a sidebar or menu open', async () => {
  mockMobileViewport(390)
  await renderConsole()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Toggle sidebar' }))
  const menu = screen.getByRole('dialog', { name: 'Sidebar' })
  const link = within(menu).getByRole('link', { name: 'Channel status' })
  expect(link).toHaveAttribute('href', '/channel-status')
  await user.click(link)
  expect(
    await screen.findByRole('heading', { name: 'Channel status' })
  ).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Toggle sidebar' })
  ).not.toBeInTheDocument()
})

it('keeps the expanded sidebar narrow and lets long labels wrap beyond the minimum row height', async () => {
  await renderConsole()
  const navigation = screen.getByRole('navigation', { name: 'Console' })
  const frame = navigation.closest<HTMLElement>('[data-slot=sidebar-wrapper]')
  expect(frame?.style.getPropertyValue('--sidebar-width')).toBe('15rem')
  expect(frame?.style.getPropertyValue('--sidebar-width-icon')).toBe('4rem')
  expect(navigation.querySelector('.console-nav')).toHaveClass('gap-4')
  const labels = navigation.querySelectorAll('[data-slot=sidebar-group-label]')
  expect(
    within(navigation).getByRole('group', { name: 'Workbench' })
  ).toBeVisible()
  for (const label of labels) {
    expect(label).toHaveClass(
      'md:text-xs',
      'md:leading-4',
      'font-semibold',
      'wrap-anywhere'
    )
  }
  const links = navigation.querySelectorAll('[data-sidebar=menu-button]')
  expect(links.length).toBeGreaterThan(0)
  for (const link of links) {
    expect(link).toHaveClass('min-h-10', 'text-sm', '[&_svg]:size-4.5')
  }
  expect(within(navigation).getByText('API Keys')).toHaveClass(
    'min-w-0',
    'wrap-anywhere'
  )
})

it('uses a sidebar title and documentation search field while exposing only the shared header actions', async () => {
  await renderConsole()
  expect(screen.getByRole('heading', { name: 'Console' })).toHaveClass(
    'text-base',
    'truncate'
  )
  expect(screen.getByRole('button', { name: 'Toggle sidebar' })).toHaveClass(
    'size-10'
  )
  const search = screen.getByRole('button', { name: 'Search console' })
  expect(search.closest('[data-slot=card-header]')).toHaveClass('px-3')
  expect(search.closest('[data-slot=card]')).toHaveClass(
    'rounded-panel',
    'py-3'
  )
  expect(document.querySelector('[data-sidebar=menu-button]')).toHaveClass(
    'md:rounded-tile'
  )
  expect(search.closest('[data-slot=card]')).toContainElement(
    screen.getByRole('heading', { name: 'Console' })
  )
  expect(search).toHaveClass(
    'h-10',
    'sm:pr-14',
    'rounded-xl',
    'text-muted-foreground',
    'bg-muted'
  )
  const header = screen.getByRole('banner')
  expect(header.firstElementChild).toHaveClass('max-w-[1800px]')
  expect(search.closest('[data-slot=card]')).toContainElement(
    document.querySelector('[data-sidebar=content]')
  )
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
  'keeps the rounded header aligned with its page through scrolling (public=%s)',
  async (publicPage) => {
    await renderConsole(publicPage)
    const header = screen.getByRole('banner')
    const nav = within(header).getByRole('navigation')
    expect(nav).toHaveClass(
      'grid',
      'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]',
      'px-3',
      'md:px-4'
    )
    const links = within(nav).getByRole('link', { name: 'Docs' }).parentElement
    expect(links).toHaveClass('justify-self-center', 'w-max', 'gap-1')
    expect(links).not.toContainElement(
      within(nav).getAllByRole('button', { name: 'Change language' })[0]
    )
    const width = publicPage ? 'max-w-7xl' : 'max-w-[1800px]'
    expect(header).toHaveClass('fixed', 'bg-background', 'pb-3', 'md:pb-4')
    for (const offset of [0, 80, 0]) {
      vi.stubGlobal('scrollY', offset)
      fireEvent.scroll(window)
      fireEvent.scroll(screen.getByText('Key management content'), {
        target: { scrollTop: offset },
      })
      expect(header.firstElementChild).toHaveClass(width)
      expect(nav).toHaveClass('h-14', 'md:h-16', 'rounded-shell')
    }
  }
)

it('opens the full notification center from the compact header', async () => {
  mockMobileViewport(390)
  await renderConsole(false, false, '/keys', true)
  const link = within(screen.getByRole('banner')).getByRole('link', {
    name: 'Notifications',
  })
  expect(link).toHaveAttribute('href', '/notifications?tab=notice')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('dismisses the desktop notification panel when switching to the compact reader', async () => {
  const resize = mockMobileViewport(1280)
  await renderConsole()
  const user = userEvent.setup()
  const bell = { name: 'Notifications' }
  const panel = { name: 'Notification center' }
  await user.click(screen.getByRole('button', bell))
  await user.click(screen.getByRole('tab', { name: 'Timeline' }))
  expect(screen.getByRole('dialog', panel)).toBeVisible()

  resize(390)
  expect(screen.getByRole('link', bell)).toHaveAttribute(
    'href',
    '/notifications?tab=announcements'
  )
  resize(1280)
  expect(screen.queryByRole('dialog', panel)).not.toBeInTheDocument()
  expect(screen.getByRole('button', bell)).toHaveAttribute(
    'aria-expanded',
    'false'
  )
})

it.each([800, 1280])(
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
      name: 'Notification center',
    })
    expect(
      screen.getAllByRole('dialog', { name: 'Notification center' })
    ).toHaveLength(1)
    expect(panel).toHaveClass('overflow-hidden')
    fireEvent.scroll(within(panel).getByRole('tabpanel'), {
      target: { scrollTop: 180 },
    })
    expect(panel).toBeVisible()

    await user.click(within(panel).getByRole('tab', { name: 'Timeline' }))
    expect(
      within(panel).getByRole('tab', { name: 'Timeline' })
    ).toHaveAttribute('aria-selected', 'true')
    expect(
      within(panel).getByText('Timeline entry remains available.')
    ).toBeVisible()
    expect(
      screen.getAllByRole('dialog', { name: 'Notification center' })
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
    const page = title.closest('main')
    const body = screen.getByText('Key management content').parentElement
    expect(page).not.toHaveClass('overflow-hidden')
    expect(page).not.toHaveClass('overflow-auto')
    expect(body).not.toHaveClass('overflow-auto')
    if (fixedContent) expect(body).toHaveClass('overflow-hidden')
    else expect(body).not.toHaveClass('overflow-hidden')
    expect(page).toContainElement(
      screen.getByRole('button', { name: 'Save changes' })
    )
    const pagination = screen.getByText('Page 1 of 2')
    expect(page).toContainElement(pagination)
    const heading = title.closest('[data-slot=page-header]')
    expect(heading).toHaveClass('bg-card', 'rounded-panel')
    const actions = heading?.querySelector('[data-slot=page-actions]')
    expect(actions).toHaveClass('items-center', 'justify-end', 'flex-wrap')
    expect(actions).not.toContainElement(title)
    expect(actions).toContainElement(
      screen.getByRole('button', { name: 'Save changes' })
    )
    expect(heading).not.toContainElement(body)
    if (!fixedContent) {
      expect(pagination.closest('[data-slot=page-footer]')).toHaveClass(
        'bg-card',
        'rounded-panel'
      )
      expect(body).not.toHaveClass('flex-1')
    }
    const panel = body?.closest('[data-slot=table-panel]')
    if (fixedContent) {
      expect(panel).toContainElement(pagination)
      expect(panel).not.toContainElement(title)
      expect(body).not.toContainElement(pagination)
    } else {
      expect(panel).toBeNull()
    }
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

it('keeps a fixed table page above the screen bottom as the page scrolls and resizes', async () => {
  let pageTop = 140
  vi.stubGlobal('innerHeight', 900)
  const originalBounds = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.matches('[data-slot=section-page]')) {
        return new DOMRect(0, pageTop, 1200, 0)
      }
      return originalBounds.call(this)
    }
  )
  await renderConsole(false, true)
  const page = screen
    .getByRole('heading', { name: 'API Keys' })
    .closest<HTMLElement>('[data-slot=section-page]')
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
    .closest<HTMLElement>('[data-slot=section-page]')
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
      if (this.matches('[data-slot=section-page]')) {
        return new DOMRect(0, 260, 358, 0)
      }
      return originalBounds.call(this)
    }
  )
  await renderConsole(false, true)
  const page = screen
    .getByRole('heading', { name: 'API Keys' })
    .closest<HTMLElement>('[data-slot=section-page]')
  expect(page).toHaveStyle({ height: '260px' })
  viewport.height = 700
  viewport.dispatchEvent(new Event('resize'))
  await waitFor(() => expect(page).toHaveStyle({ height: '460px' }))
})

it.each([true, false])(
  'keeps settings content in a single panel below its title (fixed=%s)',
  async (fixed) => {
    await renderConsole(false, fixed, '/system-settings')
    const content = screen.getByText('Settings content')
    const title = screen.getByRole('heading', { name: 'System info' })
    const panel = content.closest('.rounded-panel')
    expect(panel).toHaveClass('bg-card', 'shadow-panel')
    expect(panel).not.toContainElement(title)
    expect(panel?.parentElement?.closest('.rounded-panel')).toBeNull()
    if (fixed) {
      expect(panel?.closest('[data-slot=table-panel]')).toBeInTheDocument()
    } else {
      expect(panel).toHaveClass('p-4', 'md:p-5')
    }
  }
)

it.each([undefined, 'true', 'false'])(
  'uses a compact sidebar on tablets unless explicitly expanded (saved=%s)',
  async (saved) => {
    mockMobileViewport(768)
    if (saved) document.cookie = `sidebar_state=${saved}; path=/`
    await renderConsole()
    const sidebar = document.querySelector('[data-slot=sidebar]')
    const expanded = saved === 'true'
    expect(sidebar).toHaveAttribute(
      'data-state',
      expanded ? 'expanded' : 'collapsed'
    )
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Toggle sidebar' }))
    expect(sidebar).toHaveAttribute(
      'data-state',
      expanded ? 'collapsed' : 'expanded'
    )
  }
)

it('marks the console section active when visiting a nested management page', async () => {
  await renderConsole()
  const nav = within(screen.getByRole('banner')).getByRole('navigation')
  expect(within(nav).getByRole('link', { name: 'Console' })).toHaveClass(
    'bg-accent',
    'text-accent-foreground'
  )
  expect(within(nav).getByRole('link', { name: 'Home' })).not.toHaveClass(
    'bg-accent'
  )
})

it.each([true, false])(
  'contains mobile navigation focus and returns it on Escape (public=%s)',
  async (publicPage) => {
    mockMobileViewport(390)
    await renderConsole(publicPage)
    const user = userEvent.setup()
    const toggle = screen.getByRole('button', {
      name: publicPage ? 'Toggle navigation menu' : 'Toggle sidebar',
    })
    await user.click(toggle)
    const menu = screen.getByRole('dialog', {
      name: publicPage ? 'Navigation links' : 'Sidebar',
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const lastLink = publicPage
      ? within(menu).getByRole('button', { name: 'Go to Dashboard' })
      : within(menu).getByRole('link', { name: 'Profile' })
    expect(within(menu).getByRole('link', { name: 'Docs' })).toBeVisible()
    lastLink.focus()
    await user.tab()
    expect(menu).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
  }
)

it('collapses a crowded desktop navigation and restores it when the links fit again', async () => {
  mockMobileViewport(1024)
  let available = 910
  const measure = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.matches('[data-slot=header-links]')) {
        return new DOMRect(0, 0, 610, 32)
      }
      if (this.matches('[data-slot=header-actions]')) {
        return new DOMRect(0, 0, 166, 36)
      }
      if (this.matches('header nav')) return new DOMRect(0, 0, available, 64)
      return measure.call(this)
    }
  )
  await renderConsole(true)
  const header = within(screen.getByRole('banner'))
  const toggle = header.getByRole('button', { name: 'Toggle navigation menu' })
  expect(header.queryByRole('link', { name: 'Docs' })).not.toBeInTheDocument()
  await userEvent.setup().click(toggle)
  expect(screen.getByRole('dialog', { name: 'Navigation links' })).toBeVisible()
  available = 1180
  fireEvent.resize(window)
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )
  expect(header.getByRole('link', { name: 'Docs' })).toBeVisible()
})

it.each([390, 1280])(
  'mounts one set of 36px toolbar buttons with matching 18px icons at %ipx',
  async (width) => {
    mockMobileViewport(width)
    await renderConsole(true)
    const header = within(screen.getByRole('banner'))
    const actions = header
      .getByRole('button', { name: 'Toggle theme' })
      .closest('[data-slot=header-actions]')
    expect(actions).toHaveClass('flex', 'gap-1')
    expect(actions).toContainElement(
      header.getByRole(width < 768 ? 'link' : 'button', {
        name: 'Notifications',
      })
    )
    expect(actions).toContainElement(
      header.getByRole('button', { name: 'Alice' })
    )
    const names = ['Change language', 'Toggle theme', 'Notifications', 'Alice']
    if (width < 1024) names.push('Toggle navigation menu')
    for (const name of names) {
      const control = header.getByRole(
        name === 'Notifications' && width < 768 ? 'link' : 'button',
        { name }
      )
      expect(control).toHaveClass('size-9')
      expect(control.querySelector('svg')).toHaveClass('size-4.5')
    }
    await userEvent
      .setup()
      .click(header.getByRole('button', { name: 'Change language' }))
    const english = screen.getByRole('menuitemradio', { name: 'English' })
    expect(english).toHaveAttribute('aria-checked', 'true')
    expect(english).toHaveClass('rounded-control', 'min-h-9')
    expect(english.closest('[role=menu]')).toHaveClass(
      'rounded-tile',
      'max-md:rounded-xl',
      'p-1'
    )
    expect(
      screen.getByRole('menuitemradio', { name: 'Français' })
    ).toHaveAttribute('aria-checked', 'false')
  }
)

it('releases the mobile menu scroll lock when switching to desktop', async () => {
  const resize = mockMobileViewport(390)
  await renderConsole(true)
  const toggle = screen.getByRole('button', { name: 'Toggle navigation menu' })
  await userEvent.setup().click(toggle)
  expect(screen.getByRole('dialog', { name: 'Navigation links' })).toBeVisible()
  resize(1280)
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  )
  expect(document.body.style.overflow).toBe('')
  resize(390)
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

it('reveals a clipped active link inside a short sidebar without scrolling the page', async () => {
  const originalBounds = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.matches('[data-sidebar=content]')) {
        return new DOMRect(0, 200, 240, 300)
      }
      if (this.matches('[data-sidebar=menu-button][data-active]')) {
        const viewport = this.closest('[data-sidebar=content]')
        return new DOMRect(0, 492 - (viewport?.scrollTop ?? 0), 224, 32)
      }
      return originalBounds.call(this)
    }
  )
  await renderConsole()
  const viewport = document.querySelector('[data-sidebar=content]')
  const active = viewport?.querySelector(
    '[data-sidebar=menu-button][data-active]'
  )
  expect(active).toBeInTheDocument()
  expect(active?.getBoundingClientRect().bottom).toBeLessThanOrEqual(500)
  expect(window.scrollY).toBe(0)
})

it.each([390, 1280])(
  'reveals the first child of a group opened at the bottom of a short sidebar at %ipx',
  async (width) => {
    mockMobileViewport(width)
    const observers = new Map<Element, () => void>()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        callback: () => void
        constructor(callback: () => void) {
          this.callback = callback
        }
        observe(target: Element) {
          observers.set(target, this.callback)
        }
        unobserve(target: Element) {
          observers.delete(target)
        }
        disconnect() {}
      }
    )
    await renderConsole(false, false, '/system-settings')
    if (width === 390) {
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: 'Toggle sidebar' }))
      await screen.findByRole('dialog', { name: 'Sidebar' })
    }
    const nav = screen.getByRole('navigation', { name: 'Console' })
    const viewport =
      nav.closest<HTMLElement>('[data-slot=dialog-scroll]') ?? nav
    const trigger = within(nav).getByRole('button', { name: 'Operations' })
    await userEvent.setup().click(trigger)
    const first = within(viewport).getByRole('link', {
      name: 'System Behavior',
    })
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 200, 240, 300)
    )
    vi.spyOn(trigger, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 786 - viewport.scrollTop, 224, 44)
    )
    const panel = first.closest('[data-slot=collapsible-content]')
    if (!panel) throw new Error('Missing operations panel')
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 500, 224, 360)
    )
    vi.spyOn(first, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 836 - viewport.scrollTop, 204, 40)
    )
    viewport.scrollTop = 330
    const resize = observers.get(viewport)
    if (!resize) throw new Error('Missing sidebar resize handler')
    act(resize)
    expect(trigger).toHaveFocus()
    expect(trigger.getBoundingClientRect().top).toBeGreaterThanOrEqual(200)
    expect(first.getBoundingClientRect().bottom).toBeLessThanOrEqual(500)
    expect(window.scrollY).toBe(0)
  }
)

it('keeps keyboard focus in the sidebar when a shortcut replaces the focused search control', async () => {
  await renderConsole()
  const user = userEvent.setup()
  const toggle = screen.getByRole('button', { name: 'Toggle sidebar' })
  screen.getByRole('button', { name: 'Search console' }).focus()
  await user.keyboard('{Control>}b{/Control}')
  expect(toggle).toHaveFocus()
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  const save = screen.getByRole('button', { name: 'Save changes' })
  save.focus()
  await user.keyboard('{Control>}b{/Control}')
  expect(save).toHaveFocus()
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
})

it('keeps the navigation header while editing a channel without the rail', async () => {
  await renderConsole(false, false, '/channels/new')
  expect(screen.getByRole('banner')).toBeVisible()
  expect(screen.queryByRole('navigation', { name: 'Console' })).toBeNull()
  expect(screen.getByText('Key management content')).toBeVisible()
})

it('collapses and expands the console sidebar from its title', async () => {
  await renderConsole()
  const user = userEvent.setup()
  const toggle = screen.getByRole('button', { name: 'Toggle sidebar' })
  const search = screen.getByRole('button', { name: 'Search console' })
  expect(search.closest('[data-slot=card]')).toContainElement(toggle)
  const current = () =>
    within(screen.getByRole('navigation', { name: 'Console' })).getByRole(
      'link',
      { name: 'API Keys', current: 'page' }
    )
  const previous = current().getAttribute('href')
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(toggle).toHaveAttribute(
    'aria-controls',
    screen.getByRole('navigation', { name: 'Console' }).id
  )
  await user.click(toggle)
  expect(
    screen.queryByRole('heading', { name: 'Console' })
  ).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Search console' })).toBeVisible()
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(current()).toHaveAttribute('href', previous)
  expect(toggle).toHaveFocus()
  const viewport = document.querySelector('[data-sidebar=content]')
  expect(viewport).toHaveClass('overflow-y-auto', 'no-scrollbar')
  expect(viewport).not.toHaveClass('hover-scrollbar')
  expect(viewport).not.toHaveClass(
    'group-data-[collapsible=icon]:overflow-hidden'
  )
  await user.click(toggle)
  expect(toggle).toHaveFocus()
  expect(current()).toHaveAttribute('href', previous)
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
    expect(sidebar?.querySelector('[data-slot=card]')).toHaveClass(
      'group-data-[collapsible=icon]:rounded-shell',
      'group-data-[collapsible=icon]:py-2.5'
    )
    expect(screen.getByRole('button', { name: 'Search console' })).toHaveClass(
      'rounded-tile',
      'size-11',
      '[&_svg]:size-5'
    )
    expect(screen.getByRole('button', { name: 'Toggle sidebar' })).toHaveClass(
      'rounded-tile',
      'size-11',
      '[&_svg]:size-5'
    )
    // Leave 10px on each side of the compact 44px target.
    const menuContainers = sidebar?.querySelectorAll(
      '[data-sidebar=group], [data-sidebar=header]'
    )
    expect(menuContainers?.length).toBeGreaterThan(0)
    menuContainers?.forEach((container) => {
      expect(container).toHaveClass('group-data-[collapsible=icon]:px-2.5')
    })
    sidebar
      ?.querySelectorAll('[data-sidebar=menu-button]')
      .forEach((button) => {
        expect(button).toHaveClass(
          'group-data-[collapsible=icon]:size-11!',
          '[&_svg]:size-5'
        )
        expect(button.getAttribute('aria-label')).toBeTruthy()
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
    'md:px-6',
    'xl:px-8',
    'justify-center',
    'gap-3',
    'md:gap-4'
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
    screen.getAllByRole('menuitemradio').map((item) => item.textContent?.trim())
  ).toEqual(['Light', 'Dark', 'System'])
  const light = screen.getByRole('menuitemradio', { name: 'Light' })
  const dark = screen.getByRole('menuitemradio', { name: 'Dark' })
  expect(light.parentElement).toHaveClass('grid', 'gap-1')
  expect(light.parentElement).toContainElement(dark)
  await user.hover(dark)
  expect(light).toHaveAttribute('aria-checked', 'true')
  expect(dark).toHaveAttribute('aria-checked', 'false')
  await user.click(dark)
  await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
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
    const bar = within(screen.getByRole('banner'))
    const search = bar.getByRole('button', { name: 'Search console' })
    expect(bar.getByRole('button', { name: 'Toggle sidebar' })).toBeVisible()
    expect(bar.getByRole('button', { name: 'Alice' })).toBeVisible()
    expect(bar.getByRole('link', { name: 'Notifications' })).toBeVisible()
    for (const name of [
      'Toggle navigation menu',
      'Change language',
      'Toggle theme',
    ]) {
      expect(bar.queryByRole('button', { name })).toBeNull()
    }
    expect(screen.getByRole('main')).toHaveAttribute('id', 'content')
    expect(
      screen.getByRole('heading', { name: 'API Keys', level: 1 })
    ).toBeVisible()
    expect(document.querySelector('[data-slot=console-workspace]')).toHaveClass(
      'px-4'
    )
    expect(
      document.querySelector('[data-slot=console-workspace]')
    ).not.toHaveClass('sm:px-5')
    const title = screen.getByRole('heading', { name: 'API Keys' })
    expect(title.closest('[data-slot=page-header]')).toHaveClass('px-4')
    expect(
      screen.getByText('Key management content').parentElement
    ).toHaveClass('px-0')
    expect(screen.getByText('Page 1 of 2')).toHaveClass('px-4')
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
    'h-10'
  )
  expect(document.querySelector('[data-sidebar=content]')).toBeInTheDocument()
  resize(390)
  expect(
    screen.getByRole('button', { name: 'Toggle sidebar' })
  ).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('keeps the public page frame full width with the same mobile gutter', async () => {
  mockMobileViewport(720)
  await renderConsole(true)
  expect(
    screen.getByText('Key management content').closest('main')?.parentElement
  ).toHaveClass('px-4', 'max-md:max-w-none')
})

it.each([390, 720])(
  'opens a scrollable mobile directory dialog beside search and closes it on navigation at %ipx',
  async (width) => {
    mockMobileViewport(width)
    const router = await renderConsole()
    const user = userEvent.setup()
    const pageSearch = screen.getByRole('button', { name: 'Search console' })
    const toggle = screen.getByRole('button', { name: 'Toggle sidebar' })
    expect(screen.getByRole('banner')).toContainElement(toggle)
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
    expect(directory).toHaveClass(
      'overflow-y-auto',
      'px-3',
      'sm:px-3',
      'pb-2',
      'sm:pb-2'
    )
    expect(directory).toHaveTextContent('API Keys')
    const navigation = screen.getByRole('navigation', { name: 'Console' })
    expect(navigation).toBeVisible()
    expect(directory).toContainElement(navigation)
    expect(navigation.querySelector('[data-sidebar=group]')).toHaveClass('px-0')
    expect(navigation.querySelector('[data-sidebar=menu-button]')).toHaveClass(
      'rounded-control',
      'min-h-11',
      'text-base',
      '[&_svg]:size-5'
    )
    expect(
      within(directory).getByRole('button', { name: 'Change language' })
    ).toBeVisible()
    expect(
      within(directory).getByRole('button', { name: 'Toggle theme' })
    ).toBeVisible()
    const docs = within(directory).getByRole('link', { name: 'Docs' })
    expect(docs).toBeVisible()
    expect(
      navigation.closest('[data-slot=dialog-scroll]')
    ).not.toContainElement(docs)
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

it.each([390, 1280])(
  'uses a single account icon with a named trigger and no initials at %ipx',
  async (width) => {
    mockMobileViewport(width)
    await renderConsole()
    const header = screen.getByRole('banner')
    for (const trigger of within(header).getAllByRole('button', {
      name: 'Alice',
    })) {
      expect(trigger).toHaveClass('size-9')
      expect(trigger.querySelector('svg')).toHaveClass('size-4.5')
      expect(trigger.querySelector('[data-slot=avatar]')).toBeNull()
      expect(trigger.textContent).toBe('')
    }
    await userEvent
      .setup()
      .click(within(header).getAllByRole('button', { name: 'Alice' })[0])
    expect(
      await screen.findByRole('menuitem', { name: 'Profile' })
    ).toBeVisible()
    const name = within(screen.getByRole('menu')).getByText('Alice')
    expect(name.closest('[role="menuitem"], button, a')).toBeNull()
    expect(name.closest('.bg-muted, .bg-accent, .hover\\:bg-accent')).toBeNull()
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
