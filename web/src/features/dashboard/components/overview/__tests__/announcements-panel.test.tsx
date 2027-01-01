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
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, assert, beforeAll, expect, it } from 'vitest'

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
        type: 'success',
        publishDate: '2026-10-01T12:00:00.000Z',
        content:
          '## Maintenance window\n\n**Gateway update**\nStarts at midnight.\n\n- Requests remain available.\n- [Read the guide](https://example.com/guide)',
        extra: 'Check the `service_status` field.',
      },
    ],
  })
  return render(
    <QueryClientProvider client={client}>
      <AnnouncementsPanel />
    </QueryClientProvider>
  )
}

it('keeps overflowing announcements keyboard-scrollable without a track over the cards', () => {
  renderAnnouncements()
  const list = screen.getByRole('list', { name: 'Timeline' })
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

it('centers the status dot in the visible preview at either edge and restores the original link', async () => {
  // Vitest stubs CSS imports, so apply the real edge rules to the rendered card.
  const styles = readFileSync(
    resolve(import.meta.dirname, '../../../../../styles/scroll-cards.css'),
    'utf8'
  )
  render(<style>{styles}</style>)
  renderAnnouncements()
  const link = screen.getByRole('link', { name: 'Read the guide' })
  const card = link.closest<HTMLElement>('[data-card-title]')
  const viewport = link.closest<HTMLElement>('[data-slot=scroll-area-viewport]')
  assert.isNotNull(card)
  assert.isNotNull(viewport)
  const marker = card.querySelector<HTMLElement>(':scope > [aria-hidden=true]')
  assert.isNotNull(marker)
  expect(marker).toHaveClass('bg-primary')
  viewport.getBoundingClientRect = () => new DOMRect(0, 0, 320, 220)
  let y = 175
  card.getBoundingClientRect = () => new DOMRect(0, y, 320, 160)
  fireEvent.scroll(viewport)
  await waitFor(() => expect(card).toHaveAttribute('data-edge', 'preview'))
  expect(marker).toBeVisible()
  expect(getComputedStyle(marker).alignSelf).toBe('center')
  expect(link).not.toBeVisible()
  y = -100
  fireEvent.scroll(viewport)
  await waitFor(() =>
    expect(card.style.getPropertyValue('--edge-start')).toBe('100px')
  )
  expect(marker).toBeVisible()
  expect(getComputedStyle(marker).alignSelf).toBe('center')
  expect(getComputedStyle(marker).translate).not.toBe('none')
  y = -140
  fireEvent.scroll(viewport)
  await waitFor(() => expect(card).toHaveAttribute('data-edge', 'sliver'))
  expect(marker).toBeVisible()
  expect(getComputedStyle(marker).alignSelf).toBe('center')
  y = 0
  fireEvent.scroll(viewport)
  await waitFor(() => expect(card).not.toHaveAttribute('data-edge'))
  expect(getComputedStyle(marker).alignSelf).not.toBe('center')
  expect(getComputedStyle(marker).translate).toBe('none')
  expect(link).toBeVisible()
  expect(screen.getByRole('link')).toBe(link)
})

it('aligns the note and date with the heading in a blue timeline card without adding a details link', () => {
  renderAnnouncements()
  expect(screen.getByText('Timeline')).toBeVisible()
  const heading = screen.getByRole('heading', { name: 'Maintenance window' })
  expect(heading.closest('li')).toHaveClass('bg-tone-blue')
  const body = heading.closest('.prose')
  const note = screen.getByText('service_status').closest('.prose')
  expect(note?.parentElement).toBe(body?.parentElement)
  expect(note).not.toHaveClass('ps-3')
  const date = screen.getByRole('time')
  expect(date).toHaveAttribute('datetime', '2026-10-01T12:00:00.000Z')
  expect(date.parentElement).toBe(body?.parentElement)
  const link = screen.getByRole('link')
  expect(link).toHaveAccessibleName('Read the guide')
  expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(link.closest('button')).toBeNull()
})
