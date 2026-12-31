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
  Link,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { api } from '@/lib/api'
import { Route } from '@/routes/legal'

import { LegalPage } from '..'

const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: Infinity } },
})
afterEach(() => {
  cleanup()
  client.clear()
  vi.restoreAllMocks()
})

async function renderPage(entry: string) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  client.setQueryData(['status'], {
    user_agreement_enabled: true,
    privacy_policy_enabled: true,
  })
  client.setQueryData(['notice'], { success: true, data: '' })
  const root = createRootRoute()
  const home = createRoute({
    getParentRoute: () => root,
    path: '/',
    component: () => <p>Home page</p>,
  })
  const docs = createRoute({
    getParentRoute: () => root,
    path: '/docs',
    component: () => (
      <Link to='/legal' search={{ document: 'agreement' }}>
        Open terms
      </Link>
    ),
  })
  const legal = createRoute({
    getParentRoute: () => root,
    path: '/legal',
    validateSearch: Route.options.validateSearch,
    component: LegalPage,
  })
  const router = createRouter({
    routeTree: root.addChildren([home, docs, legal]),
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

it('switches between documents without adding another step to the back stack', async () => {
  const user = userEvent.setup()
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data: {
      success: true,
      data:
        url === '/api/user-agreement'
          ? '## Terms of use'
          : 'https://example.org/privacy',
    },
  }))
  const router = await renderPage('/docs')
  await user.click(screen.getByRole('link', { name: 'Open terms' }))
  expect(
    await screen.findByRole('heading', { name: 'Terms of use' })
  ).toBeVisible()
  const nav = screen.getByRole('navigation', { name: 'Legal' })
  expect(
    within(nav).getByRole('link', { name: 'User Agreement' })
  ).toHaveAttribute('aria-current', 'page')
  await user.click(within(nav).getByRole('link', { name: 'Privacy Policy' }))
  const external = await screen.findByRole('link', { name: 'View document' })
  expect(external).toHaveAttribute('href', 'https://example.org/privacy')
  expect(external).toHaveAttribute('rel', 'noopener noreferrer')
  expect(router.state.location.search).toMatchObject({ document: 'privacy' })
  expect(get.mock.calls.map(([url]) => url)).toEqual([
    '/api/user-agreement',
    '/api/privacy-policy',
  ])
  await user.click(screen.getByRole('button', { name: 'Back' }))
  expect(await screen.findByRole('link', { name: 'Open terms' })).toBeVisible()
})

it('offers both documents and a home fallback on compact direct visits to an empty policy', async () => {
  const user = userEvent.setup()
  vi.spyOn(window, 'matchMedia').mockImplementation((media) => ({
    matches: media.includes('max-width') || media.includes('reduced-motion'),
    media,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
  vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: '' } })
  await renderPage('/legal?document=privacy')
  expect(
    await screen.findByText(
      'The administrator has not configured a privacy policy yet.'
    )
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Legal' }))
  const panel = await screen.findByRole('dialog', { name: 'Legal' })
  await user.click(within(panel).getByRole('link', { name: 'User Agreement' }))
  expect(
    await screen.findByText(
      'The administrator has not configured a user agreement yet.'
    )
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Back' }))
  expect(await screen.findByText('Home page')).toBeVisible()
})
