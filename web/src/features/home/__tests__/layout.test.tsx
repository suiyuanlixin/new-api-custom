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
import { assert, expect, it, vi } from 'vitest'

import { CTA, Features, Hero, HowItWorks, Stats } from '../components'
import { HeroTerminalDemo } from '../components/hero-terminal-demo'

async function renderActions(signedIn = false, docsLink?: string) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })
  client.setQueryData(['status'], { docs_link: docsLink })
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <>
          <Hero isAuthenticated={signedIn} />
          <CTA isAuthenticated={signedIn} />
        </>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  return screen.findByRole('heading', { level: 1 })
}

it('keeps the mobile hero actions and supported app links compact and touchable', async () => {
  const heading = await renderActions()
  expect(heading).toHaveClass('text-balance', 'wrap-anywhere')
  expect(heading.parentElement).toHaveClass('@container')
  const section = heading.closest('section')
  assert.isNotNull(section)
  expect(section).toHaveClass('rounded-hero', 'bg-card')
  const hero = within(section)
  const start = hero.getByRole('button', { name: 'Get Started' })
  expect(start.parentElement).toHaveClass('flex-wrap', 'gap-2')
  for (const name of ['Get Started', 'View Pricing', 'Docs']) {
    expect(hero.getByRole('button', { name })).toHaveClass(
      'h-11',
      'px-2.5',
      'sm:px-4'
    )
  }
  const app = screen.getByRole('link', { name: 'CC Switch' })
  expect(app).toHaveClass('min-h-11', 'px-1.5')
  expect(app).toHaveAttribute('href', 'https://ccswitch.io')
  expect(start).toHaveAttribute('href', '/sign-up')
  expect(hero.getByRole('button', { name: 'Docs' })).toHaveAttribute(
    'href',
    '/docs'
  )
})

it('keeps returning users on the dashboard path and respects custom documentation links', async () => {
  await renderActions(true, 'https://docs.example.com')
  expect(
    screen.queryByRole('button', { name: 'Get Started' })
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('button', { name: 'Go to Dashboard' })
  ).toHaveAttribute('href', '/dashboard')
  const docs = screen.getByRole('button', { name: 'Docs' })
  expect(docs).toHaveAttribute('href', 'https://docs.example.com')
  expect(docs).toHaveAttribute('target', '_blank')
  expect(docs).toHaveAttribute('rel', 'noopener noreferrer')
})

it('keeps long code samples within the terminal when switching protocols', async () => {
  const user = userEvent.setup()
  render(<HeroTerminalDemo />)
  expect(screen.getByRole('button', { name: 'Chat' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  const gemini = screen.getByRole('button', { name: 'Gemini' })
  await user.click(gemini)
  const route = await screen.findByText(
    '/v1beta/models/{model}:generateContent',
    { selector: 'code' }
  )
  expect(route).toHaveClass('min-w-0', 'overflow-x-auto')
  expect(route.parentElement).toHaveClass('bg-secondary')
  expect(route.parentElement).not.toHaveClass('border-b')
  expect(gemini).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText('"candidates"').closest('div')).toHaveClass(
    'whitespace-pre-wrap',
    'wrap-anywhere'
  )
  expect(screen.getByText('curl').parentElement).toHaveClass(
    'whitespace-pre-wrap',
    'wrap-anywhere'
  )
})

it('uses two columns for tablet feature tiles before expanding to the wide grid', () => {
  render(<Features />)
  const title = screen.getByRole('heading', { name: 'Lightning Fast' })
  const tile = title.closest('li')
  expect(tile).toHaveClass(
    'lg:col-span-2',
    'min-w-0',
    'rounded-tile',
    'bg-muted'
  )
  expect(tile?.parentElement).toHaveClass(
    'grid-cols-1',
    'md:grid-cols-2',
    'lg:grid-cols-3',
    'gap-3',
    'md:gap-4'
  )
})

it('keeps narrow stats in pairs', () => {
  render(<Stats />)
  const stat = screen.getByText('compatible API routes')
  expect(stat.parentElement?.parentElement).toHaveClass(
    'grid-cols-2',
    'md:grid-cols-4',
    'gap-3'
  )
  expect(stat).toHaveClass('text-balance')
  expect(stat.parentElement).toHaveClass('rounded-tile', 'bg-muted')
  expect(stat.parentElement?.parentElement).toHaveClass(
    'rounded-hero',
    'p-3.5',
    'md:p-4'
  )
  expect(stat.parentElement?.parentElement).not.toHaveClass('md:divide-x')
})

it('stacks onboarding steps in order on phones', () => {
  render(<HowItWorks />)
  const step = screen.getByRole('heading', { name: 'Connect' }).closest('li')
  expect(step?.parentElement).toHaveClass('grid-cols-1', 'md:grid-cols-3')
})
