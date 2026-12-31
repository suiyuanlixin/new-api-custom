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
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { OverviewDashboard } from '../overview-dashboard'

const storageKey = 'dashboard_overview_setup_guide_expanded'
let client: QueryClient
let usageFailed: boolean
let keyLookupError: Error | null
const animationsDescriptor = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getAnimations'
)

beforeEach(() => {
  if (!animationsDescriptor) {
    Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
      configurable: true,
      value: () => [],
    })
  }
  window.localStorage.clear()
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  useAuthStore.getState().auth.setUser({
    id: 1,
    username: 'dashboard-user',
    role: 1,
    quota: 1000000,
    used_quota: 1000,
    request_count: 1,
  })
  client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  usageFailed = false
  keyLookupError = null
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    switch (url) {
      case '/api/token/?p=1&size=10':
        if (keyLookupError) throw keyLookupError
        return {
          data: {
            success: true,
            data: {
              items: [{ id: 1, name: 'App key', key: 'masked', status: 1 }],
            },
          },
        }
      case '/api/status':
        return {
          data: {
            data: {
              api_info_enabled: false,
              announcements_enabled: false,
              faq_enabled: false,
              uptime_kuma_enabled: true,
            },
          },
        }
      case '/api/user/models':
        return { data: { success: true, data: ['gpt-4o-mini'] } }
      case '/api/data/self':
        if (usageFailed) {
          return { data: { success: false, message: 'Unavailable' } }
        }
        return { data: { success: true, data: [] } }
      default:
        throw new Error(`Unexpected dashboard request: ${url}`)
    }
  })
})

afterEach(() => {
  cleanup()
  client.clear()
  if (!animationsDescriptor) {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
  useAuthStore.setState(useAuthStore.getInitialState(), true)
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  window.localStorage.clear()
})

async function renderOverview() {
  const router = createRouter({
    routeTree: createRootRoute({ component: OverviewDashboard }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

describe('overview summary', () => {
  it('identifies both daily trends separately from the hourly usage card', async () => {
    await renderOverview()
    expect(await screen.findAllByText('Last 7 days')).toHaveLength(2)
    expect(
      screen.getByText('Historical Usage').closest('.rounded-tile')
    ).toHaveClass('bg-tone-sky')
    expect(
      screen.getByText('Request Count').closest('.rounded-tile')
    ).toHaveClass('bg-tone-violet')
    const chart = screen.getByText('Hourly trend').closest('.rounded-tile')
    const curve = chart?.querySelector(
      'path[vector-effect="non-scaling-stroke"]'
    )
    expect(curve?.getAttribute('d')?.match(/C/g)).toHaveLength(23)
    expect(curve).toHaveAttribute('stroke-linecap', 'round')
    expect(curve?.closest('svg')?.parentElement?.parentElement).not.toHaveClass(
      'hidden'
    )
    expect(await screen.findByText('No recent usage')).toBeVisible()
  })

  it('does not report healthy or zero consumption when the usage request fails', async () => {
    usageFailed = true
    await renderOverview()
    expect(await screen.findByText('Failed to load')).toBeVisible()
    expect(screen.queryByText('Healthy')).not.toBeInTheDocument()
    expect(screen.queryByText('No recent usage')).not.toBeInTheDocument()
    expect(screen.getByText('Credit remaining')).toBeVisible()
  })
})

describe('overview setup guide', () => {
  it('shows usage first without a Kuma preview when a legacy Kuma setting exists', async () => {
    await renderOverview()

    expect(
      await screen.findByRole('heading', { name: 'Overview' })
    ).toBeVisible()
    expect(api.get).not.toHaveBeenCalledWith('/api/uptime/status')
    expect(
      screen.queryByText('No uptime monitoring configured')
    ).not.toBeInTheDocument()

    const toggle = await screen.findByRole('button', { name: 'Setup guide' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(
      screen.getAllByRole('heading').map((heading) => heading.textContent)
    ).toEqual(['Overview', 'Usage at a glance'])
    expect(screen.queryByText('Setup guide complete')).not.toBeInTheDocument()
    expect(screen.queryByText('Setup progress: 3/3')).not.toBeInTheDocument()
    for (const name of ['API Keys', 'Channels', 'Usage Logs', 'Pricing']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    const panel = document.querySelector(
      `[id="${toggle.getAttribute('aria-controls')}"]`
    )
    expect(panel).toBeInTheDocument()
    expect(panel).not.toBeVisible()
  })

  it('keeps four equal overview tiles under one header and wallet action at every width', async () => {
    await renderOverview()
    const usage = await screen.findByText('Historical Usage')
    const grid = usage.closest('.grid')
    expect(grid).toHaveClass(
      'grid-cols-2',
      '@4xl/content:grid-cols-4',
      'gap-2',
      'md:gap-3'
    )
    expect(grid?.closest('.rounded-panel')).toHaveClass('p-2.5', 'md:p-3')
    expect(screen.getByText('Runway').closest('.bg-secondary')).toHaveClass(
      'rounded-inset'
    )
    expect(grid).toContainElement(screen.getByText('Credit remaining'))
    expect(grid).toContainElement(screen.getByText('Request Count'))
    expect(screen.getByText('Runway').closest('.grid')).toHaveClass(
      'grid-cols-1',
      'sm:grid-cols-2'
    )
    expect(
      screen.getByText('Credit remaining').closest('.rounded-tile')
    ).toContainElement(screen.getByText('Runway'))
    const wallet = screen.getByText('Wallet').closest('a')
    expect(wallet).toHaveAttribute('href', '/wallet')
    expect(grid).not.toContainElement(wallet)
    expect(await screen.findByText('Healthy')).toBeVisible()
  })

  it('wraps the runway label and text status in a narrow balance tile', async () => {
    await renderOverview()
    const status = await screen.findByText('No recent usage')
    const label = screen.getByText('Runway')
    for (const text of [label, status]) {
      expect(text).toHaveClass('wrap-anywhere')
      expect(text).not.toHaveClass('truncate')
    }
    const details = label.closest('.grid')
    const usage = details?.querySelector('.tabular-nums')
    expect(usage).toHaveAttribute('title', usage?.textContent)
  })

  it('gives compact overview labels room before wrapping long translations', async () => {
    await renderOverview()
    const label = await screen.findByText('Historical Usage')
    expect(label).toHaveClass('text-balance', 'line-clamp-2')
    expect(label).toHaveAttribute('title', 'Historical Usage')
    expect(
      label.parentElement?.querySelector('[aria-hidden=true]')
    ).toHaveClass('@max-sm/content:hidden')
  })

  it('separates route, announcement, and FAQ entries while retaining keyboard access', async () => {
    const user = userEvent.setup()
    client.setQueryData(['status'], {
      api_info_enabled: true,
      announcements_enabled: true,
      faq_enabled: true,
      api_info: [
        {
          url: 'https://example.test/v1',
          route: 'West route',
          description: 'Example route',
          color: 'blue',
        },
      ],
      announcements: [{ content: 'Scheduled maintenance', type: 'warning' }],
      faq: [
        {
          question: 'Which route is available?',
          answer: 'Use the western endpoint.',
        },
      ],
    })
    await renderOverview()
    const route = await screen.findByText('West route')
    expect(route.closest('.rounded-tile')).toHaveClass('bg-tone-blue')
    expect(route.closest('[role=region]')).toHaveClass('px-1.5', 'md:px-2')
    expect(screen.getByText('Scheduled maintenance').closest('li')).toHaveClass(
      'bg-tone-orange',
      'rounded-tile'
    )
    const question = screen.getByRole('button', {
      name: /Which route is available/,
    })
    expect(question.closest('[data-slot=accordion-item]')).toHaveClass(
      'bg-muted',
      'rounded-tile'
    )
    expect(question.closest('[data-slot=scroll-area]')).toBeNull()
    expect(route.closest('[data-slot=scroll-area]')).toHaveClass('max-h-96')
    expect(route.closest('[data-slot=scroll-area-viewport]')).toHaveClass(
      'rounded-tile',
      'max-h-[inherit]'
    )
    expect(route.closest('.scroll-cards')).not.toBeNull()
    question.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Use the western endpoint.')).toBeVisible()
  })

  it('keeps long usage descriptions on one line above aligned sparklines', async () => {
    await renderOverview()
    const caption = await screen.findByText(/^Consumed in the last 24 hours/)
    expect(caption).toHaveClass('truncate', 'text-muted-foreground')
    expect(caption).toHaveAttribute('title', caption.textContent)
    expect(caption.closest('.rounded-tile')).toHaveClass('bg-tone-blue')
    expect(
      screen.getByText('Credit remaining').closest('.rounded-tile')
    ).toHaveClass('bg-muted')
  })

  it('toggles the completed guide with the keyboard and restores focus after hiding it', async () => {
    const user = userEvent.setup()
    await renderOverview()
    const toggle = await screen.findByRole('button', { name: 'Setup guide' })

    await user.tab()
    expect(toggle).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(
      document.querySelector(`[id="${toggle.getAttribute('aria-controls')}"]`)
    ).toBeVisible()
    expect(
      screen.getByRole('heading', {
        name: 'Build on your API gateway in minutes',
      })
    ).toBeVisible()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^API Keys/ })).toBeVisible()
    )

    const template = screen.getByText(/\$API_KEY/)
    expect(template).toBeVisible()
    expect(template).not.toHaveTextContent('masked')
    expect(
      screen.getByText(
        'Set API_KEY in your terminal before running this example.'
      )
    ).toBeVisible()
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
    await user.click(toggle)
    await user.click(screen.getByRole('button', { name: 'Hide setup guide' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
  })

  it('copies a quoted endpoint and a JSON model name without copying the account key', async () => {
    localStorage.setItem(storageKey, 'expanded')
    client.setQueryData(['status'], {
      api_info_enabled: true,
      api_info: [
        {
          url: 'https://demo.example.test/team/v1',
          route: 'Demo',
          description: 'Local',
          color: 'blue',
        },
      ],
      announcements_enabled: false,
      faq_enabled: false,
    })
    client.setQueryData(
      ['dashboard', 'overview', 'user-models', 1, undefined],
      ['team "Blue" model']
    )
    const user = userEvent.setup()
    await renderOverview()
    await user.click(
      await screen.findByRole('button', { name: 'Copy to clipboard' })
    )
    const value = await navigator.clipboard.readText()
    expect(value).toContain(
      "curl 'https://demo.example.test/team/v1/chat/completions'"
    )
    expect(value).toContain(
      JSON.stringify({
        model: 'team "Blue" model',
        messages: [{ role: 'user', content: 'Say hello in one sentence.' }],
      })
    )
    expect(value).toContain('Bearer $API_KEY')
    expect(value).not.toContain('masked')
  })

  it('restores the completed guide preference after remounting', async () => {
    const user = userEvent.setup()
    const first = await renderOverview()
    await user.click(await screen.findByRole('button', { name: 'Setup guide' }))
    first.unmount()

    const second = await renderOverview()
    expect(
      await screen.findByRole('button', { name: 'Setup guide' })
    ).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Hide setup guide' }))
    second.unmount()

    await renderOverview()
    expect(
      await screen.findByRole('button', { name: 'Setup guide' })
    ).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Setup guide complete')).not.toBeInTheDocument()
  })

  it('keeps the existing progress banner when an incomplete guide is manually collapsed', async () => {
    const user = userEvent.setup()
    useAuthStore
      .getState()
      .auth.setUser({ id: 1, username: 'new-user', role: 1 })
    await renderOverview()

    await user.click(
      await screen.findByRole('button', { name: 'Hide setup guide' })
    )
    expect(screen.getByText('Setup progress: 1/3')).toBeVisible()
    expect(
      screen.getByText('Setup guide is collapsed. Expand it anytime.')
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'API Keys' })).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Setup guide' })
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show setup guide' }))
    expect(
      screen.getByRole('button', { name: 'Hide setup guide' })
    ).toBeVisible()
  })

  it('removes the collapsed progress banner when the remaining setup step completes', async () => {
    useAuthStore.getState().auth.setUser({
      id: 1,
      username: 'dashboard-user',
      role: 1,
      quota: 1000000,
    })
    window.localStorage.setItem(storageKey, 'collapsed')
    await renderOverview()
    expect(await screen.findByText('Setup progress: 2/3')).toBeVisible()

    act(() => {
      useAuthStore.getState().auth.setUser({
        id: 1,
        username: 'dashboard-user',
        role: 1,
        quota: 1000000,
        request_count: 1,
      })
    })
    expect(
      await screen.findByRole('button', { name: 'Setup guide' })
    ).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText(/Setup progress:/)).not.toBeInTheDocument()
  })

  it('does not show a completed setup entry when the key lookup fails', async () => {
    keyLookupError = new Error('Key lookup unavailable')
    await renderOverview()

    expect(
      await screen.findByRole('button', { name: 'Hide setup guide' })
    ).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Setup guide' })
    ).not.toBeInTheDocument()
  })
})
