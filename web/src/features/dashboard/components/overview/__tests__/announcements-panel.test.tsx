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
  RouterContextProvider,
} from '@tanstack/react-router'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { AnnouncementsPanel } from '../announcements-panel'

const client = new QueryClient()

beforeAll(() => {
  // jsdom has no animation API for the real scroll area.
  if (typeof HTMLElement.prototype.getAnimations === 'function') return
  HTMLElement.prototype.getAnimations = () => []
  return () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})

afterEach(() => {
  cleanup()
  client.clear()
})

function renderAnnouncements() {
  client.setQueryData(['status'], {
    announcements_enabled: true,
    announcements: [
      {
        id: 4,
        content:
          '## Maintenance window\n\n**Gateway update**\nStarts at midnight.\n\n- Requests remain available.\n- [Read the guide](https://example.com/guide)',
        extra: 'Check the `service_status` field.',
      },
    ],
  })
  return render(
    <QueryClientProvider client={client}>
      <RouterContextProvider
        router={createRouter({
          routeTree: createRootRoute(),
          history: createMemoryHistory(),
        })}
      >
        <AnnouncementsPanel />
      </RouterContextProvider>
    </QueryClientProvider>
  )
}

it('keeps overflowing announcements keyboard-scrollable without a track over the cards', () => {
  renderAnnouncements()
  const list = screen.getByRole('list', { name: 'Announcements' })
  const viewport = list.closest<HTMLElement>('[data-slot=scroll-area-viewport]')
  expect(viewport).not.toBeNull()
  if (!viewport) return
  Object.defineProperties(viewport, {
    clientHeight: { value: 180 },
    scrollHeight: { value: 360 },
    clientWidth: { value: 320 },
    scrollWidth: { value: 320 },
  })
  fireEvent.scroll(viewport, { target: { scrollTop: 60 } })

  expect(viewport).toHaveAttribute('tabindex', '0')
  expect(document.querySelector('[data-slot=scroll-area-scrollbar]')).toBeNull()
  expect(viewport).toHaveClass('rounded-tile', 'max-h-[inherit]')
  expect(list).toHaveClass('scroll-cards')
  expect(
    screen.getByText('Requests remain available.').closest('ul')
  ).not.toHaveClass('scroll-cards')
})

it('renders Markdown blocks, line breaks and the full note in the overview itself', () => {
  renderAnnouncements()

  expect(
    screen.getByRole('heading', { level: 2, name: 'Maintenance window' })
  ).toBeVisible()
  const update = screen.getByText('Gateway update')
  expect(update.tagName).toBe('STRONG')
  expect(update.nextSibling?.nodeName).toBe('BR')
  expect(screen.getByText('Requests remain available.').tagName).toBe('LI')
  expect(screen.getByText('service_status').tagName).toBe('CODE')
  expect(screen.getByRole('link', { name: 'Read the guide' })).toHaveAttribute(
    'href',
    'https://example.com/guide'
  )
})

it('keeps announcement links separate from the keyboard-accessible details action', async () => {
  const user = userEvent.setup()
  renderAnnouncements()

  const link = screen.getByRole('link', { name: 'Read the guide' })
  expect(link.closest('button')).toBeNull()
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  await user.click(link)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  await user.tab()
  const details = within(
    screen.getByRole('list', { name: 'Announcements' })
  ).getByRole('link', { name: 'Click for details' })
  expect(details).toHaveFocus()
  const destination = new URL(
    details.getAttribute('href') ?? '',
    location.origin
  )
  expect(destination.pathname).toBe('/notifications')
  expect(destination.searchParams.get('item')).toBe('id:4')
  expect(details).not.toHaveAttribute('aria-haspopup')
})
