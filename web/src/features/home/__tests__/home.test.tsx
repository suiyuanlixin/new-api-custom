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
import { afterEach, assert, expect, it, vi } from 'vitest'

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

function mockChapterLayout(extraViewportHeight = 0) {
  let height = 800
  // jsdom does not lay out sections, so give each a distinct scroll position.
  const rect = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.classList.contains('home-stage')) {
        return new DOMRect(0, 0, 1200, height)
      }
      if (this.classList.contains('home-pages') || this.id === 'connect') {
        return new DOMRect(0, 0, 1200, height + extraViewportHeight)
      }
      if (this.dataset.anchor === 'true' && this.dataset.spot === 'pebble') {
        if (this.closest('#intro')) return new DOMRect(150, 550, 132, 132)
        if (this.closest('#models')) return new DOMRect(536, 364, 128, 128)
      }
      if (this.dataset.anchor === 'true') return new DOMRect(40, 80, 120, 120)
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
    expect(picker.querySelector('.home-emblem')).toBeNull()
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
    expect(picker.querySelector('.home-emblem')).toBeVisible()
    await userEvent.setup().click(picker)
    const command = connect.getByText(/^curl\s/, { selector: 'pre code' })
    expect(command).toBeVisible()
    expect(command).toHaveTextContent('claude-fable-5.2')
  }
)

it('paints the home background behind the whole footer when legal links wrap', async () => {
  const styles = readFileSync(
    resolve(import.meta.dirname, '../../../styles/home.css'),
    'utf8'
  )
  render(<style>{styles}</style>)
  await renderHome({
    user_agreement_enabled: true,
    privacy_policy_enabled: true,
  })
  const footer = screen.getByRole('contentinfo')
  const surface = screen.getByRole('main').parentElement
  assert.isNotNull(surface)
  expect(surface).toContainElement(footer)
  expect(getComputedStyle(surface).background).toBe('var(--paper)')
  expect(getComputedStyle(footer).backgroundColor).toBe('rgba(0, 0, 0, 0)')
})

it('reserves exactly the wrapped footer height in the final chapter, including when it shrinks', async () => {
  mockChapterLayout()
  const { connect } = await renderHome({
    user_agreement_enabled: true,
    privacy_policy_enabled: true,
  })
  const footer = screen.getByRole('contentinfo')
  const surface = screen.getByRole('main').parentElement
  assert.isNotNull(surface)
  expect(surface).toContainElement(connect.getByRole('heading'))
  expect(surface).toContainElement(footer)
  for (const height of [135, 101, 88]) {
    vi.spyOn(footer, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 390, height)
    )
    fireEvent.resize(window)
    expect(surface.style.getPropertyValue('--footer-space')).toBe(`${height}px`)
  }
})

it('keeps one fixed, non-interactive backdrop for all five chapters', async () => {
  const styles = readFileSync(
    resolve(import.meta.dirname, '../../../styles/home.css'),
    'utf8'
  )
  render(<style>{styles}</style>)
  await renderHome()
  const layers = screen.getByRole('main').querySelectorAll('.home-confetti')
  expect(layers).toHaveLength(1)
  const art = layers[0]
  expect(art.closest('section')).toBeNull()
  expect(art).toHaveAttribute('aria-hidden', 'true')
  expect(art).toHaveStyle({ position: 'fixed', pointerEvents: 'none' })
  expect(art.querySelectorAll('.home-star')).toHaveLength(2)
  expect(art.querySelectorAll('.home-seed')).toHaveLength(2)
  for (const motif of ['fan', 'rainbow', 'petals', 'wave']) {
    expect(art.querySelector(`.home-${motif}`)).toBeInTheDocument()
  }
})

it('keeps the terminal emblems around the code in brand order when the model changes', async () => {
  const styles = readFileSync(
    resolve(import.meta.dirname, '../../../styles/home.css'),
    'utf8'
  )
  render(<style>{styles}</style>)
  const { models, connect } = await renderHome()
  const user = userEvent.setup()
  const last = connect.getByRole('heading').closest('section')
  for (const name of ['claude-fable-5.2', 'gemini-4-carbon', 'gpt-6.3-astra']) {
    await user.click(models.getByRole('button', { name }))
    const slots = [
      ...(last?.querySelectorAll<HTMLElement>('[data-spot]') ?? []),
    ]
    expect(slots.map((el) => el.dataset.spot)).toEqual([
      'bloom',
      'pebble',
      'spark',
    ])
    expect(slots.map((el) => getComputedStyle(el).position)).toEqual([
      'absolute',
      'absolute',
      'absolute',
    ])
    expect(slots.map((el) => getComputedStyle(el).left)).toEqual([
      '7%',
      '20%',
      '93%',
    ])
    expect(slots.map((el) => getComputedStyle(el).top)).toEqual([
      '34%',
      '83%',
      '51%',
    ])
  }
})

it('arcs the middle logo toward its card without backing up during the opening', async () => {
  mockChapterLayout()
  vi.stubGlobal('innerHeight', 800)
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((value) => ({
    ...match(value),
    matches: false,
  }))
  await renderHome()
  const mark = document.querySelector<HTMLElement>(
    '.home-traveler:has([data-motif=pebble])'
  )
  const track = document.querySelector<HTMLElement>('.home-track')
  const positions: number[] = []
  for (const top of [200, 400, 480, 560, 720, 800]) {
    vi.stubGlobal('scrollY', top)
    fireEvent.scroll(window)
    await waitFor(() =>
      expect(track?.style.getPropertyValue('--chapter-position')).toBe(
        String(top / 800)
      )
    )
    // jsdom exposes the rendered translation but has no layout engine.
    const [x, y] = [
      ...(mark?.style.transform.matchAll(/(-?[\d.]+)px/g) ?? []),
    ].map((match) => Number(match[1]))
    positions.push(x)
    if (top === 400) {
      // Halfway through, the logo leads horizontally while still near mid-height.
      expect(x).toBeGreaterThan(420)
      expect(y).toBeGreaterThan(440)
      expect(y).toBeLessThan(465)
    }
  }
  expect(positions.at(-1)).toBeCloseTo(536)
  expect(positions).toEqual([...positions].sort((a, b) => a - b))
})

it('carries the same three emblems through all five chapters and back without blank frames', async () => {
  mockChapterLayout()
  vi.stubGlobal('innerHeight', 800)
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((value) => ({
    ...match(value),
    matches: false,
  }))
  const { intro, models, connect } = await renderHome()
  const title = intro.getByRole('heading')
  const picker = models.getByRole('button', { name: 'claude-fable-5.2' })
  const command = connect.getByText(/^curl\s/, { selector: 'pre code' })
  await waitFor(() => expect(picker).not.toBeVisible())
  const marks = document.querySelectorAll<HTMLElement>('.home-traveler')
  expect(marks).toHaveLength(3)
  const art = document.querySelector('.home-confetti')
  assert.isNotNull(art)
  const cutouts = [...art.children]
  await waitFor(() => {
    for (const mark of marks) {
      expect(mark.style.transform).not.toContain('scale(0)')
    }
  })
  vi.stubGlobal('scrollY', 400)
  fireEvent.scroll(window)
  await waitFor(() => expect(picker).toBeVisible())
  expect(title).toBeVisible()
  expect(command).not.toBeVisible()
  for (const step of [1, 1.5, 2, 2.5, 3, 3.5, 4, 3, 2, 1]) {
    vi.stubGlobal('scrollY', step * 800)
    fireEvent.scroll(window)
    const current = document.querySelector(`#${ids[Math.round(step)]}`)
    await waitFor(() => expect(current?.querySelector('h2')).toBeVisible())
    expect(document.querySelector('.home-confetti')).toBe(art)
    cutouts.forEach((piece, i) => expect(art.children[i]).toBe(piece))
    if (step === 4) expect(command).toBeVisible()
    for (const mark of marks) {
      expect(mark).toBeVisible()
      expect(mark.style.transform).not.toContain('scale(0)')
      const motif =
        mark.querySelector<HTMLElement>('[data-motif]')?.dataset.motif
      expect(current?.querySelector(`[data-spot="${motif}"]`)).not.toBeNull()
      const glyphs = [...mark.querySelectorAll('.home-brand')]
      expect(
        glyphs.some((glyph) => Number(getComputedStyle(glyph).opacity) > 0)
      ).toBe(true)
    }
  }
})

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

it('keeps the logos aligned as the taller last panel scrolls away with the footer', async () => {
  mockChapterLayout(80)
  vi.stubGlobal('innerHeight', 880)
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((value) => ({
    ...match(value),
    matches: false,
  }))
  const { connect } = await renderHome()
  const panel = connect.getByRole('heading').closest<HTMLElement>('.home-inner')
  const logo = document.querySelector<HTMLElement>('.home-traveler')
  // The 880px sticky panel is already moving with the document. The 800px
  // artwork layer must catch up for its remaining 80px of sticky travel.
  vi.stubGlobal('scrollY', 3240)
  fireEvent.scroll(window)
  await waitFor(() => expect(logo?.style.transform).toContain('40px,40px,0'))
  expect(panel?.style.transform).toBe('none')
})

it('lands on the requested chapter when the viewport changes during a wheel turn', async () => {
  const resize = mockChapterLayout()
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((value) => ({
    ...match(value),
    matches: false,
  }))
  vi.stubGlobal('innerHeight', 800)
  const { intro } = await renderHome()
  fireEvent.wheel(intro.getByRole('heading'), { deltaY: 100 })
  vi.stubGlobal('innerHeight', 640)
  resize(640)
  await waitFor(() =>
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      top: 640,
      behavior: 'instant',
    })
  )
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

it('starts a reverse transition instead of jumping from the footer to the top', async () => {
  mockChapterLayout()
  vi.stubGlobal('innerHeight', 800)
  vi.stubGlobal('scrollY', 3200)
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((value) => ({
    ...match(value),
    matches: false,
  }))
  const { main, router, connect } = await renderHome()
  await waitFor(() => expect(connect.getByRole('heading')).toBeVisible())
  const footer = within(screen.getByRole('contentinfo'))
  fireEvent.click(footer.getByRole('button', { name: 'Back to the beginning' }))
  await waitFor(() => expect(router.state.location.hash).toBe('intro'))
  expect(main.getByRole('region', { name: site })).toHaveFocus()
  await waitFor(() =>
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: expect.any(Number),
      behavior: 'instant',
    })
  )
  expect(window.scrollTo).not.toHaveBeenCalledWith({
    top: 0,
    behavior: 'instant',
  })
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

it('realigns a mobile icon when its translated label widens the node without resizing the page', async () => {
  mockChapterLayout()
  vi.stubGlobal('scrollY', 1600)
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...match(query),
    matches: query.includes('width <'),
  }))
  const callbacks = new Set<() => void>()
  vi.stubGlobal(
    'ResizeObserver',
    class extends ResizeObserver {
      constructor(private callback: ResizeObserverCallback) {
        super(callback)
      }
      observe(target: Element) {
        if (target.matches('.home-app')) {
          callbacks.add(() =>
            this.callback([{ target } as ResizeObserverEntry], this)
          )
        }
      }
    }
  )
  const { flow } = await renderHome()
  const slot = flow
    .getByText('Your application')
    .closest('.home-app')
    ?.querySelector('.home-spot')
  assert.isDefined(slot)
  assert.isNotNull(slot)
  const mark = document.querySelector<HTMLElement>(
    '.home-traveler:has([data-motif=pebble])'
  )
  await waitFor(() =>
    expect(mark?.style.transform).toContain('translate3d(40px,')
  )
  // Only the centered icon moves. The panel and stage keep their origin.
  slot.getBoundingClientRect = () => new DOMRect(25, 80, 120, 120)
  act(() => callbacks.forEach((notify) => notify()))
  await waitFor(() =>
    expect(mark?.style.transform).toContain('translate3d(25px,')
  )
})

it('keeps the moving mobile logo clear of the gateway label as it settles and leaves', async () => {
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...match(query),
    matches: query.includes('width <'),
  }))
  const rect = HTMLElement.prototype.getBoundingClientRect
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      if (this.matches('.home-stage, .home-page, .home-inner')) {
        return new DOMRect(0, 0, 390, 844)
      }
      if (this.dataset.anchor === 'true') {
        if (this.closest('#models')) return new DOMRect(34, 220, 62, 62)
        if (this.closest('#flow')) return new DOMRect(134, 317, 49, 49)
        return new DOMRect(242, 303, 24, 24)
      }
      return rect.call(this)
    }
  )
  await renderHome()
  const mark = document.querySelector<HTMLElement>(
    '.home-traveler:has([data-motif=bloom])'
  )
  assert.isNotNull(mark)
  const track = document.querySelector<HTMLElement>('.home-track')
  for (const top of [1620, 1756]) {
    vi.stubGlobal('scrollY', top)
    fireEvent.scroll(window)
    await waitFor(() => {
      expect(
        Number(track?.style.getPropertyValue('--chapter-position'))
      ).toBeCloseTo(top / 844, 3)
      const transform = mark.style.transform.match(
        /translate3d\(([-.\d]+)px,([-.\d]+)px,0\) scale\(([.\d]+)\)/
      )
      assert.isNotNull(transform)
      expect(Number(transform[2])).toBeGreaterThan(300)
      // The 200px emblem scales from its top left. The label begins at x=195.
      expect(Number(transform[1]) + 200 * Number(transform[3])).toBeLessThan(
        195
      )
    })
  }
})

it('routes mobile requests through three distinct channels to one response and animates only the selected route', async () => {
  mockChapterLayout()
  vi.stubGlobal('scrollY', 1600)
  const match = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...match(query),
    matches: query.includes('width <'),
  }))
  const user = userEvent.setup()
  const { flow } = await renderHome()
  const region = flow.getByRole('heading').closest('section')
  assert.isNotNull(region)
  const routes = [
    ...region.querySelectorAll('.home-branches svg > path:not(.home-packet)'),
  ]
  expect(routes).toHaveLength(3)
  const paths = routes.map((path) => path.getAttribute('d'))
  expect(new Set(paths).size).toBe(3)
  // The three lines fan out below the gateway and meet again above the result.
  for (const path of paths) {
    expect(path).toMatch(/^M150 0 .* 150 160$/)
  }
  await waitFor(() =>
    expect(region.querySelector('.home-packet')?.getAttribute('d')).toBe(
      paths[0]
    )
  )
  expect(region.querySelector('.home-packet')).not.toHaveAttribute(
    'vector-effect',
    'non-scaling-stroke'
  )
  await user.click(flow.getByRole('button', { name: 'Simulate failover' }))
  expect(flow.getByText('Primary channel')).toHaveAttribute(
    'data-failed',
    'true'
  )
  expect(flow.getByText('Backup channel')).toHaveAttribute('data-live', 'true')
  expect(region.querySelector('.home-packet')).toHaveAttribute('d', paths[1])
  vi.stubGlobal('scrollY', 2400)
  fireEvent.scroll(window)
  await waitFor(() =>
    expect(region.querySelectorAll('.home-packet')).toHaveLength(0)
  )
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

it('moves the checkmark without outlining or resizing the selected model card', async () => {
  // Vitest stubs stylesheet imports. Apply the gallery rules to the real controls.
  const styles = readFileSync(
    resolve(import.meta.dirname, '../../../styles/home.css'),
    'utf8'
  )
  render(<style>{styles}</style>)
  const user = userEvent.setup()
  const { models } = await renderHome()
  const group = models.getByRole('group', { name: 'Model selection' })
  const options = within(group).getAllByRole('button')
  for (const option of options) {
    await user.click(option)
    expect(option).toHaveAttribute('aria-pressed', 'true')
    expect(group.querySelectorAll('.home-selected')).toHaveLength(1)
    expect(option.querySelector('.home-selected')).toBeVisible()
    expect(getComputedStyle(option).boxShadow).not.toContain('inset')
    const widths = options.map((button) => getComputedStyle(button).flexGrow)
    const marks = group.querySelectorAll('[data-spot]')
    expect(new Set(widths).size).toBe(1)
    expect(
      new Set(Array.from(marks, (mark) => getComputedStyle(mark).width)).size
    ).toBe(1)
  }
})

it('introduces the data before the twelve request bars and updates only the last bar on a retry', async () => {
  const user = userEvent.setup()
  const { insights, flow } = await renderHome()
  expect(insights.getAllByRole('heading')[0]).toHaveTextContent(
    'Track every call'
  )
  const plot = insights
    .getByText('Request trend')
    .closest('[data-tone]')
    ?.querySelector('.home-plot')
  expect(plot?.querySelector('svg')).toBeNull()
  const bars = [...(plot?.querySelectorAll('i') ?? [])]
  expect(bars).toHaveLength(12)
  const previous = bars.map((bar) => bar.style.height)
  await user.click(flow.getByRole('button', { name: 'Simulate failover' }))
  expect(bars.slice(0, 11).map((bar) => bar.style.height)).toEqual(
    previous.slice(0, 11)
  )
  expect(bars[11].style.height).not.toBe(previous[11])
})
