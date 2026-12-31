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
  act,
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
    models: within(main.getByRole('region', { name: 'Choose a model' })),
    flow: within(
      main.getByRole('region', { name: 'One request, multiple routes' })
    ),
    insights: within(main.getByRole('region', { name: 'Track every call' })),
    connect: within(main.getByRole('region', { name: 'One call away' })),
  }
}

it.each([
  [
    { server_address: 'https://api.example.com' },
    'https://api.example.com',
    'https://api.example.com/v1/chat/completions',
  ],
  [
    {
      server_address: 'https://api.example.com/proxy',
      configured_server_address: 'https://api.example.com/proxy/',
    },
    'https://api.example.com/proxy/',
    'https://api.example.com/proxy/v1/chat/completions',
  ],
  [
    { server_address: 'https://api.example.com/v1' },
    'https://api.example.com/v1',
    'https://api.example.com/v1/chat/completions',
  ],
  [
    { configured_server_address: 'https://api.example.com/proxy/v1/' },
    'https://api.example.com/proxy/v1/',
    'https://api.example.com/proxy/v1/chat/completions',
  ],
  [
    { server_address: 'https://api.example.com/v1/chat/completions' },
    'https://api.example.com/v1/chat/completions',
    'https://api.example.com/v1/chat/completions',
  ],
  [
    {
      server_address: 'https://internal.example',
      configured_server_address: '',
    },
    window.location.origin,
    `${window.location.origin}/v1/chat/completions`,
  ],
  [{}, window.location.origin, `${window.location.origin}/v1/chat/completions`],
] as const)(
  'preserves the base URL and normalizes only the cURL endpoint for %j',
  async (status, expected, endpoint) => {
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
    const command = connect.getByText(/^curl\s/, { selector: 'pre code' })
    expect(command.textContent).toContain(endpoint)
    expect(command.textContent).not.toContain('/chat/completions/v1/')
    expect(command.textContent).toContain('Bearer $API_KEY')
    await user.click(connect.getByRole('button', { name: 'Copy cURL' }))
    expect(await navigator.clipboard.readText()).toBe(command.textContent)
  }
)

it.each([
  [{}, 'Start building', '/sign-up'],
  [{ register_enabled: false }, 'Sign in', '/sign-in'],
  [{ self_use_mode_enabled: true }, 'Sign in', '/sign-in'],
] as const)(
  'resolves guest actions at both ends for settings %j',
  async (status, name, path) => {
    const { intro, connect } = await renderHome(status)
    for (const region of [intro, connect]) {
      expect(region.getByRole('link', { name })).toHaveAttribute('href', path)
      expect(region.getAllByRole('link')).toHaveLength(2)
    }
  }
)

it('takes signed-in readers to the console first and then to API key creation', async () => {
  const { intro, connect } = await renderHome({ register_enabled: false }, true)
  expect(intro.getByRole('link', { name: 'Go to console' })).toHaveAttribute(
    'href',
    '/dashboard'
  )
  expect(connect.getByRole('link', { name: 'Create API key' })).toHaveAttribute(
    'href',
    '/keys'
  )
  expect(intro.queryByRole('link', { name: 'Start building' })).toBeNull()
  expect(connect.queryByRole('link', { name: 'Start building' })).toBeNull()
})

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
  const { main, models, insights } = await renderHome({
    HeaderNavModules: JSON.stringify({
      pricing: guarded,
      channelStatus: guarded,
    }),
    uptime_kuma_enabled: true,
  })
  expect(
    insights.getByRole('link', { name: 'Channel status' })
  ).toHaveAttribute('href', '/channel-status')
  expect(models.getByRole('link', { name: 'Model Square' })).toHaveAttribute(
    'href',
    '/pricing'
  )
  const destinations = main
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'))
  expect(destinations.filter((href) => href === '/pricing')).toHaveLength(1)
  expect(
    destinations.filter((href) => href === '/channel-status')
  ).toHaveLength(1)
})

const ids = ['intro', 'models', 'flow', 'insights', 'connect']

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

it.each([false, true])(
  'restores visible, operable chapters on reduced motion (mobile: %s)',
  async (mobile) => {
    mockChapterLayout()
    const match = window.matchMedia
    const query = '(prefers-reduced-motion: reduce)'
    const listeners = new EventTarget()
    let reduce = false
    vi.spyOn(window, 'matchMedia').mockImplementation((value) => {
      if (value !== query) {
        if (mobile && value.includes('width <')) {
          return { ...match(value), matches: true }
        }
        return match(value)
      }
      return {
        ...match(value),
        matches: reduce,
        addEventListener: listeners.addEventListener.bind(listeners),
        removeEventListener: listeners.removeEventListener.bind(listeners),
      }
    })
    const { models, connect } = await renderHome()
    const picker = models.getByRole('button', { name: 'claude-fable-5.2' })
    expect(document.querySelectorAll('.home-traveler')).toHaveLength(3)
    expect(document.querySelector('.home-stage')).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    await waitFor(() => expect(picker).not.toBeVisible())
    reduce = true
    act(() => {
      listeners.dispatchEvent(new Event('change'))
    })
    await waitFor(() => expect(picker).toBeVisible())
    expect(document.querySelector('.home-stage')).toBeNull()
    await userEvent.setup().click(picker)
    const command = connect.getByText(/^curl\s/, { selector: 'pre code' })
    expect(command).toBeVisible()
    expect(command).toHaveTextContent('claude-fable-5.2')
  }
)

it('keeps a tall chapter readable until its final viewport and then continues into the next chapter', async () => {
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((value) => ({
    ...match(value),
    matches: value.includes('width <'),
  }))
  vi.stubGlobal('innerHeight', 640)
  const rect = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const tops = [0, 640, 2240, 2880, 3520]
      const i = ids.indexOf(this.id)
      if (i < 0) return rect.call(this)
      return new DOMRect(0, tops[i], 375, i === 1 ? 1600 : 640)
    }
  )
  const { main, models, flow } = await renderHome()
  const option = models.getByRole('button', { name: 'claude-fable-5.2' })
  const nav = within(main.getByRole('navigation', { name: 'Home sections' }))
  vi.stubGlobal('scrollY', 1580)
  fireEvent.resize(window)
  await waitFor(() =>
    expect(nav.getByRole('link', { name: 'Model selection' })).toHaveAttribute(
      'aria-current',
      'location'
    )
  )
  expect(option).toBeVisible()
  vi.stubGlobal('scrollY', 2240)
  fireEvent.resize(window)
  await waitFor(() =>
    expect(
      flow.getByRole('button', { name: 'Simulate failover' })
    ).toBeVisible()
  )
  expect(option).not.toBeVisible()
})

it('preserves the aligned section across a resize and leaves a partial scroll alone', async () => {
  const resize = mockChapterLayout()
  const { main } = await renderHome()
  const flow = main.getByRole('region', {
    name: 'One request, multiple routes',
  })
  const scroll = vi.spyOn(flow, 'scrollIntoView')
  vi.stubGlobal('scrollY', 1600)
  resize(620)
  expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' })
  scroll.mockClear()
  vi.stubGlobal('scrollY', 1300)
  resize(780)
  expect(scroll).not.toHaveBeenCalled()
})

it('keeps only keyboard shortcuts for chapters and returns to the introduction from the footer', async () => {
  const user = userEvent.setup()
  mockChapterLayout()
  const { main, router } = await renderHome({
    user_agreement_enabled: true,
    privacy_policy_enabled: true,
  })
  const nav = within(main.getByRole('navigation', { name: 'Home sections' }))
  expect(nav.queryByRole('button')).toBeNull()
  expect(nav.getByRole('link', { name: 'Model selection' })).toHaveTextContent(
    'Model selection'
  )
  const footer = within(screen.getByRole('contentinfo'))
  expect(footer.getByRole('link', { name: 'New API' })).toHaveAttribute(
    'href',
    'https://github.com/QuantumNous/new-api'
  )
  expect(footer.getByRole('link', { name: 'User Agreement' })).toHaveAttribute(
    'href',
    '/legal?document=agreement'
  )
  expect(footer.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
    'href',
    '/legal?document=privacy'
  )
  await user.click(
    footer.getByRole('button', { name: 'Back to the beginning' })
  )
  await waitFor(() => expect(router.state.location.hash).toBe('intro'))
  expect(main.getByRole('region', { name: site })).toHaveFocus()
})

it('connects five named sections to the keyboard shortcuts and restores focus on activation', async () => {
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
  await waitFor(() => expect(router.state.location.hash).toBe('models'))
  expect(regions[1]).toHaveFocus()
  // The test environment requests reduced motion.
  expect(scroll).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' })
})

function responseTime(insights: ReturnType<typeof within>) {
  const time = insights
    .getByText('Response time')
    .closest('dt')?.nextElementSibling
  if (!(time instanceof HTMLElement)) throw new Error('Missing response time')
  expect(time).toHaveTextContent(/\d/)
  return time.textContent
}

it('keeps the trend, latency and token cards paired with their icons when switching models', async () => {
  const user = userEvent.setup()
  const { models, insights } = await renderHome()
  const buttons = models.getAllByRole('button', {
    name: /^(gpt|claude|gemini)-/,
  })
  expect(buttons).toHaveLength(3)
  for (const button of buttons) {
    await user.click(button)
    const trend = insights
      .getByRole('heading', { name: 'Request trend' })
      .closest('[data-tone]')
    expect(trend).toHaveAttribute('data-tone', button.dataset.tone)
    const tones = new Set<string>()
    for (const label of ['Request trend', 'Response time', 'Token usage']) {
      const card = insights.getByText(label).closest<HTMLElement>('[data-tone]')
      const icon = card?.querySelector<HTMLElement>('[data-spot]')
      expect(icon).toHaveAttribute('data-spot', card?.dataset.tone)
      if (icon?.dataset.spot) tones.add(icon.dataset.spot)
    }
    expect(tones.size).toBe(3)
  }
})

it('uses the selected model in the timing preview and copied cURL command', async () => {
  const user = userEvent.setup()
  const { models, insights, connect } = await renderHome()
  const picker = within(models.getByRole('group', { name: 'Model selection' }))
  const command = connect.getByText(/^curl\s/, { selector: 'pre code' })
  const times = new Set<string>()
  for (const [brand, name] of [
    ['OpenAI', 'gpt-6.3-astra'],
    ['Claude', 'claude-fable-5.2'],
    ['Gemini', 'gemini-4-carbon'],
  ]) {
    const option = picker.getByRole('button', { name })
    expect(option).toHaveTextContent(brand)
    if (name !== 'gpt-6.3-astra') await user.click(option)
    expect(option).toHaveAttribute('aria-pressed', 'true')
    expect(picker.getAllByRole('button', { pressed: true })).toHaveLength(1)
    expect(insights.getByText(name)).toBeVisible()
    times.add(responseTime(insights))
    expect(command).toHaveTextContent(name)
  }
  expect(times.size).toBeGreaterThan(1)
  await user.click(connect.getByRole('button', { name: 'Copy cURL' }))
  const copied = await navigator.clipboard.readText()
  expect(copied).toBe(command.textContent)
  expect(copied).toContain('gemini-4-carbon')
  expect(copied).not.toContain('gpt-6.3-astra')
})

it('shows a retry and changes response time on failover, then restores the normal route', async () => {
  const user = userEvent.setup()
  const { flow, insights } = await renderHome()
  const normal = flow.getByRole('button', {
    name: 'Normal request',
    pressed: true,
  })
  const backup = flow.getByRole('button', { name: 'Simulate failover' })
  const retry = 'Retried on the backup channel'
  const original = responseTime(insights)
  expect(flow.queryByText(retry)).toBeNull()
  await user.click(backup)
  expect(backup).toHaveAttribute('aria-pressed', 'true')
  expect(flow.getByText(retry)).toBeVisible()
  expect(responseTime(insights)).not.toBe(original)
  await user.click(normal)
  expect(normal).toHaveAttribute('aria-pressed', 'true')
  expect(flow.queryByText(retry)).toBeNull()
  expect(responseTime(insights)).toBe(original)
})
