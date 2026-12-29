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
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { DirectionProvider } from '@/context/direction-provider'
import { ThemeProvider } from '@/context/theme-provider'
import { STATUS_QUERY_KEY, type StatusData } from '@/lib/status-query'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { Home } from '..'

const site = 'Example Gateway'
const clients: QueryClient[] = []

afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  useAuthStore.getState().auth.reset()
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState())
  useSystemConfigStore.persist.clearStorage()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function renderHome(status: StatusData = {}, signedIn = false) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  clients.push(client)
  client.setQueryData(STATUS_QUERY_KEY, status)
  client.setQueryData(['notice'], { success: true, data: '' })
  useSystemConfigStore.getState().setConfig({ systemName: site })
  useSystemConfigStore.getState().setLoading(false)
  if (signedIn) {
    useAuthStore.getState().auth.setUser({ id: 1, username: 'reader', role: 1 })
  }
  const router = createRouter({
    routeTree: createRootRoute({ component: Home }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <DirectionProvider>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </DirectionProvider>
    </QueryClientProvider>
  )
  const main = within(screen.getByRole('main'))
  return {
    main,
    router,
    intro: within(main.getByRole('region', { name: site })),
    connect: within(main.getByRole('region', { name: 'Ready to connect?' })),
  }
}

it.each([
  [{ server_address: 'https://api.example.com' }, 'https://api.example.com'],
  [
    {
      server_address: 'https://api.example.com/proxy',
      configured_server_address: 'https://api.example.com/proxy/',
    },
    'https://api.example.com/proxy/',
  ],
  [
    { server_address: 'https://api.example.com/v1' },
    'https://api.example.com/v1',
  ],
  [
    {
      server_address: 'https://internal.example',
      configured_server_address: '',
    },
    window.location.origin,
  ],
  [{}, window.location.origin],
])(
  'displays and copies the same base URL at both ends for status %j',
  async (status, expected) => {
    const user = userEvent.setup()
    const { intro, connect } = await renderHome(status)
    for (const region of [intro, connect]) {
      const address = within(region.getByRole('definition'))
      expect(address.getByRole('code').textContent).toBe(expected)
      await navigator.clipboard.writeText('previous')
      await user.click(
        address.getByRole('button', { name: 'Copy to clipboard' })
      )
      expect(await navigator.clipboard.readText()).toBe(expected)
    }
  }
)

it.each([
  [{}, false, 'Start building', '/sign-up'],
  [{ register_enabled: false }, false, 'Sign in', '/sign-in'],
  [{ self_use_mode_enabled: true }, false, 'Sign in', '/sign-in'],
  [{ register_enabled: false }, true, 'Go to console', '/dashboard'],
] as const)(
  'resolves the entry action for settings %j and signedIn=%s',
  async (status, signedIn, name, path) => {
    const { intro, connect } = await renderHome(status, signedIn)
    for (const region of [intro, connect]) {
      expect(region.getByRole('link', { name })).toHaveAttribute('href', path)
    }
    expect(intro.getByRole('link', { name: 'See models' })).toHaveAttribute(
      'href',
      '/pricing'
    )
  }
)

it.each([
  ['', '/docs'],
  ['//invalid.example', '/docs'],
  ['javascript:void(0)', '/docs'],
  ['/docs/quick-start', '/docs/quick-start'],
  ['https://docs.example.com/guide', 'https://docs.example.com/guide'],
])(
  'resolves documentation links safely for %s',
  async (docs_link, expected) => {
    const { intro, connect } = await renderHome({ docs_link })
    for (const region of [intro, connect]) {
      const docs = region.getByRole('link', { name: /Read the docs/i })
      expect(docs).toHaveAttribute('href', expected)
      if (expected.startsWith('https:')) {
        expect(docs).toHaveAttribute('target', '_blank')
        expect(docs).toHaveAttribute('rel', 'noopener noreferrer')
      } else {
        expect(docs).not.toHaveAttribute('target', '_blank')
      }
    }
  }
)

it('omits disabled destinations throughout the page while retaining the endpoint', async () => {
  const { main, intro } = await renderHome(
    {
      docs_link: 'https://docs.example.com',
      HeaderNavModules: {
        pricing: false,
        console: false,
        docs: false,
        channelStatus: false,
      },
    },
    true
  )
  expect(
    main
      .getAllByRole('link')
      .every((a) => a.getAttribute('href')?.startsWith('#'))
  ).toBe(true)
  expect(intro.getByRole('button', { name: 'Copy to clipboard' })).toBeVisible()
})

it('keeps guarded destinations under their existing routes for guests', async () => {
  const guarded = { enabled: true, requireAuth: true }
  const { main } = await renderHome({
    HeaderNavModules: JSON.stringify({
      pricing: guarded,
      channelStatus: guarded,
    }),
    uptime_kuma_enabled: true,
  })
  expect(main.getByRole('link', { name: 'Channel status' })).toHaveAttribute(
    'href',
    '/channel-status'
  )
  expect(main.getByRole('link', { name: 'Model Square' })).toHaveAttribute(
    'href',
    '/pricing'
  )
})

const ids = ['intro', 'flow', 'models', 'insights', 'connect']

function mockChapterLayout() {
  let height = 800
  // jsdom does not lay out sections, so give each a distinct scroll position.
  const rect = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const index = ids.indexOf(this.id)
      return index < 0
        ? rect.call(this)
        : new DOMRect(0, index * height, 1200, height)
    }
  )

  return (nextHeight: number) => {
    height = nextHeight
    fireEvent.resize(window)
  }
}

it('preserves the aligned section across a resize and leaves a partial scroll alone', async () => {
  const resize = mockChapterLayout()
  const { main } = await renderHome()
  const models = main.getByRole('region', { name: 'Pick a model for the task' })
  const scroll = vi.spyOn(models, 'scrollIntoView')
  vi.stubGlobal('scrollY', 1600)
  resize(620)
  expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' })
  scroll.mockClear()
  vi.stubGlobal('scrollY', 1300)
  resize(780)
  expect(scroll).not.toHaveBeenCalled()
})

it('connects five named sections to keyboard navigation without moving the focus outside the timeline', async () => {
  const user = userEvent.setup()
  mockChapterLayout()
  const { main, router } = await renderHome()
  const nav = within(main.getByRole('navigation', { name: 'Home sections' }))
  const links = nav.getAllByRole('link')
  const regions = main.getAllByRole('region')
  expect(main.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(regions.map((region) => region.id)).toEqual(ids)
  expect(links.map((link) => link.getAttribute('href'))).toEqual(
    ids.map((id) => `#${id}`)
  )
  expect(links[0]).toHaveAttribute('aria-current', 'location')
  links[0].focus()
  for (const [key, index] of [
    ['ArrowDown', 1],
    ['PageDown', 2],
    ['ArrowRight', 3],
    ['End', 4],
    ['Home', 0],
  ] as const) {
    await user.keyboard(`{${key}}`)
    await waitFor(() => expect(router.state.location.hash).toBe(ids[index]))
    expect(links[index]).toHaveFocus()
  }
  const scroll = vi.spyOn(regions[1], 'scrollIntoView')
  await user.keyboard('{Tab}{Enter}')
  await waitFor(() => expect(router.state.location.hash).toBe('flow'))
  expect(regions[1]).toHaveFocus()
  // The test environment requests reduced motion.
  expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' })
})

it('changes the illustrative token price and keeps exactly one model type selected', async () => {
  const user = userEvent.setup()
  const { main } = await renderHome()
  const pane = within(
    main.getByRole('region', { name: 'Pick a model for the task' })
  )
  const group = within(pane.getByRole('group', { name: 'Model selection' }))
  expect(pane.getByText('Price example')).toBeVisible()
  expect(pane.getByText('per 1M input tokens')).toBeVisible()
  expect(
    group.getByRole('button', { name: 'Text', pressed: true })
  ).toBeVisible()
  expect(pane.getByText('$0.50')).toBeVisible()
  for (const [name, amount] of [
    ['Image', '$1.50'],
    ['Audio', '$2.00'],
    ['Audio', '$2.00'],
    ['Text', '$0.50'],
  ]) {
    await user.click(group.getByRole('button', { name }))
    expect(group.getAllByRole('button', { pressed: true })).toHaveLength(1)
    expect(group.getByRole('button', { name, pressed: true })).toBeVisible()
    expect(pane.getByText(amount)).toBeVisible()
  }
})
