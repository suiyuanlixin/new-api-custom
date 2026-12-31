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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { assert, beforeAll, expect, it } from 'vitest'

import { ScrollArea, ScrollBar } from '../scroll-area'

beforeAll(() => {
  // Base UI measures pending animations after mounting a viewport.
  if (typeof HTMLElement.prototype.getAnimations === 'function') return
  HTMLElement.prototype.getAnimations = () => []
  return () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})

it('lets the keyboard reach an overflowing viewport with no track on either axis', async () => {
  const user = userEvent.setup()
  render(
    <ScrollArea className='h-32'>
      <div>Wide log</div>
      <ScrollBar orientation='horizontal' />
    </ScrollArea>
  )

  const viewport = screen
    .getByText('Wide log')
    .closest<HTMLElement>('[data-slot=scroll-area-viewport]')
  assert.isNotNull(viewport)
  Object.defineProperties(viewport, {
    clientHeight: { value: 128 },
    scrollHeight: { value: 420 },
    clientWidth: { value: 320 },
    scrollWidth: { value: 640 },
  })
  fireEvent.scroll(viewport, { target: { scrollTop: 40, scrollLeft: 30 } })
  await user.tab()

  expect(viewport).toHaveFocus()
  expect(viewport).toHaveAttribute('data-overflow-x-start')
  expect(viewport).toHaveAttribute('data-overflow-y-start')
  expect(viewport).toHaveAttribute('data-overflow-y-end')
  expect(
    document.querySelector('[data-slot="scroll-area-scrollbar"]')
  ).toBeNull()
})

it('shows a compact title at the scroll edge and restores the same link as the card enters', async () => {
  render(
    <ScrollArea cardList>
      <ol className='scroll-cards'>
        <li data-card-title='Maintenance'>
          <a href='#more'>Read the update</a>
        </li>
      </ol>
    </ScrollArea>
  )
  const card = screen.getByRole('listitem')
  const link = screen.getByRole('link')
  const viewport = card.closest<HTMLElement>('[data-slot=scroll-area-viewport]')
  assert.isNotNull(viewport)
  viewport.getBoundingClientRect = () => new DOMRect(0, 0, 300, 200)
  let y = 152
  card.getBoundingClientRect = () => new DOMRect(0, y, 300, 120)
  fireEvent.scroll(viewport)
  await waitFor(() => expect(card).toHaveAttribute('data-edge', 'preview'))
  expect(card.style.getPropertyValue('--edge-end')).toBe('72px')
  y = 38
  fireEvent.scroll(viewport)
  await waitFor(() => expect(card).not.toHaveAttribute('data-edge'))
  expect(screen.getByRole('link')).toBe(link)
  y = -85
  fireEvent.scroll(viewport)
  await waitFor(() =>
    expect(card.style.getPropertyValue('--edge-start')).toBe('85px')
  )
})

it('skips the viewport in tab order when the content fits', async () => {
  const user = userEvent.setup()
  render(
    <ScrollArea>
      <a href='#details'>View details</a>
    </ScrollArea>
  )
  await user.tab()
  expect(screen.getByRole('link', { name: 'View details' })).toHaveFocus()
})
