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

    const panel = screen.getByRole('tabpanel', { name: 'Site notice' })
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

    const popup = screen.getByRole('dialog', { name: 'Notification center' })
    expect(popup).toHaveClass('overflow-hidden', 'rounded-panel')
    expect(
      within(popup).getByRole('tab', { name: 'Site notice', selected: true })
    ).toHaveClass('rounded-full', 'data-active:bg-primary')
    const body = within(popup).getByRole('tabpanel', { name: 'Site notice' })
    expect(body).toHaveClass('overflow-y-auto', 'no-scrollbar')
    expect(body).not.toContainElement(
      within(popup).getByRole('button', { name: 'Close' })
    )
    await waitFor(() =>
      expect(within(popup).getByText('End of notice.')).toBeVisible()
    )
    await userEvent.click(within(popup).getByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('shows full Markdown and only authored links in the scrollable timeline', async () => {
    const onTabChange = vi.fn()
    const props = {
      open: true,
      onOpenChange: vi.fn(),
      unreadCount: 1,
      activeTab: 'notice' as const,
      onTabChange,
      notice: 'One short platform update.',
      announcements: [
        {
          id: 1,
          type: 'success',
          content:
            '## A timeline update.\n\nSee [the guide](https://example.org/docs) for `service_status` and **issue #27**.',
          extra: 'Try **again** after updating.',
        },
      ],
      loading: false,
    }
    const { rerender } = render(<NotificationPopover {...props} />)

    await userEvent.click(screen.getByRole('tab', { name: 'Timeline' }))
    expect(onTabChange).toHaveBeenCalledWith('announcements')
    rerender(<NotificationPopover {...props} activeTab='announcements' />)

    const panel = screen.getByRole('tabpanel', { name: 'Timeline' })
    const timeline = within(panel).getByRole('list', { name: 'Timeline' })
    const item = within(timeline).getByRole('listitem')
    expect(item).toHaveClass('bg-tone-blue')
    expect(item.querySelector('[data-slot=timeline-marker]')).toHaveClass(
      'bg-primary'
    )
    const body = within(item)
    expect(
      body.getByRole('heading', { name: 'A timeline update.' })
    ).toBeVisible()
    expect(body.getByText('issue #27').tagName).toBe('STRONG')
    expect(body.getByText('service_status').tagName).toBe('CODE')
    expect(body.getByText('again').tagName).toBe('STRONG')
    expect(body.getAllByRole('link')).toHaveLength(1)
    expect(body.getByRole('link', { name: 'the guide' })).toHaveAttribute(
      'href',
      'https://example.org/docs'
    )
    expect(timeline.closest('[data-slot=scroll-area-viewport]')).toHaveClass(
      'rounded-tile',
      'max-h-[inherit]'
    )
    expect(timeline.closest('.scroll-cards')).not.toBeNull()
    expect(timeline.closest('[data-slot=scroll-area]')).not.toHaveClass('pr-3')
    expect(panel.querySelector('[data-slot=scroll-area-scrollbar]')).toBeNull()
    expect(screen.getByRole('dialog')).toHaveClass(
      'rounded-panel',
      'overflow-hidden'
    )
  })

  it('distinguishes warnings and errors by their timeline markers', () => {
    render(
      <NotificationPopover
        open
        onOpenChange={vi.fn()}
        unreadCount={2}
        activeTab='announcements'
        onTabChange={vi.fn()}
        notice=''
        announcements={[
          { type: 'warning', content: 'Maintenance soon' },
          { type: 'error', content: 'Network outage' },
        ]}
        loading={false}
      />
    )
    const [warning, error] = screen.getAllByRole('listitem')
    expect(warning.querySelector('[data-slot=timeline-marker]')).toHaveClass(
      'bg-warning'
    )
    expect(error.querySelector('[data-slot=timeline-marker]')).toHaveClass(
      'bg-destructive'
    )
  })
})
