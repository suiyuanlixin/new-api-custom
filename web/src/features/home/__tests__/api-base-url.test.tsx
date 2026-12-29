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
import { expect, it } from 'vitest'

import { STATUS_QUERY_KEY, type StatusData } from '@/lib/status-query'

import { Hero } from '../components/sections/hero'

async function renderHero(status: StatusData = {}, signedIn = false) {
  const client = new QueryClient()
  client.setQueryData(STATUS_QUERY_KEY, status)
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <Hero isAuthenticated={signedIn} />,
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

it('keeps the site heading, base URL and actions inside the rounded main panel', async () => {
  await renderHero()
  const column = screen.getByRole('heading', { level: 1 }).parentElement
  expect(column?.closest('section')).toHaveClass('rounded-hero', 'bg-card')
  expect(column).toHaveClass('flex-col', 'items-center')
  expect(column).toContainElement(screen.getByRole('term'))
  const address = screen.getByRole('definition')
  expect(column).toContainElement(address)
  expect(within(address).getByRole('code')).toBeVisible()
  expect(
    within(address).getByRole('button', { name: 'Copy to clipboard' })
  ).toBeVisible()
})

it('exposes the hero navigation as links and keeps copy as an action', async () => {
  await renderHero()
  expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute(
    'href',
    '/sign-up'
  )
  expect(screen.getByRole('link', { name: 'View Pricing' })).toHaveAttribute(
    'href',
    '/pricing'
  )
  expect(screen.getByRole('link', { name: 'Docs' })).toHaveAttribute(
    'href',
    '/docs'
  )
  expect(
    screen.getByRole('button', { name: 'Copy to clipboard' })
  ).toBeVisible()
})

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
  'displays and copies the same base URL for status %j',
  async (status, expected) => {
    const user = userEvent.setup()
    await renderHero(status)

    expect(screen.getByRole('code').textContent).toBe(expected)
    await user.click(screen.getByRole('button', { name: 'Copy to clipboard' }))
    expect(await navigator.clipboard.readText()).toBe(expected)
  }
)

it('routes signed-in viewers to their console and keeps all three destinations together', async () => {
  await renderHero({}, true)
  expect(
    screen.getAllByRole('link').map((link) => link.getAttribute('href'))
  ).toEqual(['/dashboard', '/pricing', '/docs'])
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
})
