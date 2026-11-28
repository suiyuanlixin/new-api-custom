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
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { NotificationPopover } from '../notification-popover'

const getAnimationsDescriptor = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getAnimations'
)

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  })
})

afterAll(() => {
  if (getAnimationsDescriptor) {
    Object.defineProperty(
      HTMLElement.prototype,
      'getAnimations',
      getAnimationsDescriptor
    )
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})

describe('notification popover layout', () => {
  it('lets a short notice size naturally without an inner scroll viewport or gutter', async () => {
    render(
      <NotificationPopover
        open
        onOpenChange={vi.fn()}
        unreadCount={1}
        activeTab='notice'
        onTabChange={vi.fn()}
        notice='One short platform update.'
        announcements={[]}
        loading={false}
      />
    )

    const panel = screen.getByRole('tabpanel', { name: 'Notice' })
    await waitFor(() =>
      expect(
        within(panel).getByText('One short platform update.')
      ).toBeVisible()
    )
    expect(panel.querySelector('[data-slot=scroll-area]')).toBeNull()
  })

  it('bounds long notices to the available screen without a scrollbar and keeps close usable', async () => {
    const onOpenChange = vi.fn()
    render(
      <NotificationPopover
        open
        onOpenChange={onOpenChange}
        unreadCount={1}
        activeTab='notice'
        onTabChange={vi.fn()}
        notice={`## Service update\n\n${'Details of the platform update.\n\n'.repeat(30)}End of notice.`}
        announcements={[]}
        loading={false}
      />
    )

    const popup = screen.getByRole('dialog', { name: 'System Announcements' })
    expect(popup).toHaveClass(
      'max-h-(--available-height)',
      'overflow-y-auto',
      'no-scrollbar'
    )
    await waitFor(() =>
      expect(within(popup).getByText('End of notice.')).toBeVisible()
    )
    await userEvent.click(within(popup).getByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('keeps the timeline scroll area when switching from notices', async () => {
    const onTabChange = vi.fn()
    const props = {
      open: true,
      onOpenChange: vi.fn(),
      unreadCount: 1,
      activeTab: 'notice' as const,
      onTabChange,
      notice: 'One short platform update.',
      announcements: [{ id: 1, content: 'A timeline update.' }],
      loading: false,
    }
    const { rerender } = render(<NotificationPopover {...props} />)

    await userEvent.click(screen.getByRole('tab', { name: 'Timeline' }))
    expect(onTabChange).toHaveBeenCalledWith('announcements', expect.anything())
    rerender(<NotificationPopover {...props} activeTab='announcements' />)

    const panel = screen.getByRole('tabpanel', { name: 'Timeline' })
    await waitFor(() =>
      expect(within(panel).getByText('A timeline update.')).toBeVisible()
    )
    expect(panel.querySelector('[data-slot=scroll-area]')).not.toBeNull()
  })

  it('shows a dated timeline entry with its status, rich text and note', async () => {
    const publishedAt = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString()
    render(
      <NotificationPopover
        open
        onOpenChange={vi.fn()}
        unreadCount={1}
        activeTab='announcements'
        onTabChange={vi.fn()}
        notice=''
        announcements={[
          {
            id: 7,
            type: 'warning',
            content: '**Service update**\n\nA clear platform update.',
            extra: 'Additional context for this update.',
            publishDate: publishedAt,
          },
        ]}
        loading={false}
      />
    )
    const panel = screen.getByRole('tabpanel', { name: 'Timeline' })
    const entry = within(panel).getByRole('listitem')
    await waitFor(() =>
      expect(within(entry).getByText('1 day ago')).toBeVisible()
    )
    expect(within(entry).getByRole('time')).toHaveAttribute(
      'datetime',
      publishedAt
    )
    expect(await within(entry).findByText('Service update')).toBeVisible()
    expect(
      within(entry).getByText('Additional context for this update.')
    ).toBeVisible()
    expect(entry.querySelector('[aria-hidden="true"]')).toHaveClass(
      'bg-warning'
    )
  })

  it('shows old and future dates once and preserves entries with an invalid date', async () => {
    render(
      <NotificationPopover
        open
        onOpenChange={vi.fn()}
        unreadCount={0}
        activeTab='announcements'
        onTabChange={vi.fn()}
        notice=''
        announcements={[
          {
            id: 8,
            content: 'An old announcement.',
            publishDate: '2018-06-12T12:00:00.000Z',
          },
          {
            id: 9,
            content: 'A future announcement.',
            publishDate: '2099-06-12T12:00:00.000Z',
          },
          { id: 10, content: 'An undated update.', publishDate: 'invalid' },
        ]}
        loading={false}
      />
    )

    const entries = await within(
      screen.getByRole('tabpanel', { name: 'Timeline' })
    ).findAllByRole('listitem')
    expect(entries).toHaveLength(3)
    const undated = within(entries[2])
    expect(await undated.findByText('An undated update.')).toBeVisible()
    expect(undated.queryByRole('time')).not.toBeInTheDocument()

    for (const entry of entries.slice(0, 2)) {
      const date = within(entry).getByRole('time')
      expect(date).not.toBeEmptyDOMElement()
      expect(
        within(entry).getAllByText(date.textContent, { exact: true })
      ).toEqual([date])
    }
  })
})
