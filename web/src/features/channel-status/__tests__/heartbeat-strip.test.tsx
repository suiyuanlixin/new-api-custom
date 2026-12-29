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

For commercial licensing, please contact [REDACTED]
*/
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { HeartbeatStrip } from '../components/heartbeat-history'

const checkTitle = / · (Operational|Down|Pending|Maintenance)$/
const maxBarHeightRem = 0.625 // h-2.5: the one-line picker track

function getHeightRem(element: Element) {
  const heightClass = [...element.classList].find((className) =>
    /^h-[\d.]+$/.test(className)
  )
  return Number(heightClass?.slice(2)) * 0.25
}

describe('HeartbeatStrip compact probe footer', () => {
  it('keeps every observed bar inside the compact track while distinguishing states by height', () => {
    render(
      <HeartbeatStrip
        descriptionId='strip-description'
        heartbeats={[
          { status: 1, time: '2026-10-13T01:00:00Z' },
          { status: 2, time: '2026-10-13T02:00:00Z' },
          { status: 3, time: '2026-10-13T03:00:00Z' },
          { status: 0, time: '2026-10-13T04:00:00Z' },
        ]}
      />
    )
    const bars = screen.getAllByTitle(checkTitle)

    expect(bars).toHaveLength(4)
    expect(new Set(bars.map((bar) => getHeightRem(bar))).size).toBe(4)
    for (const bar of bars) {
      expect(getHeightRem(bar)).toBeLessThanOrEqual(maxBarHeightRem)
    }
    expect(bars[0]).toHaveClass('bg-success')
    expect(bars[1]).toHaveClass('bg-warning')
    expect(bars[2]).toHaveClass('bg-info')
    expect(bars[3]).toHaveClass('bg-destructive')
  })

  it('leaves unobserved slots blank and marks the status with a plain dot', () => {
    const { container } = render(
      <HeartbeatStrip
        descriptionId='strip-description'
        heartbeats={[{ status: 1, time: '2026-10-13T01:00:00Z' }]}
      />
    )
    const blankSlots = [...container.querySelectorAll('.bg-muted')]

    expect(blankSlots).toHaveLength(15)
    for (const slot of blankSlots) {
      expect(slot).not.toHaveAttribute('title')
    }
    const caption = within(container).getByText('Operational')
    const dot = caption.previousElementSibling
    expect(caption.closest('[aria-hidden="true"]')).not.toBeNull()
    expect(caption.closest('[title]')).toBeNull()
    expect(dot).toHaveClass('rounded-full', 'bg-success')
    expect(dot?.querySelector('svg')).toBeNull()
  })

  it('announces the latest check through the hidden description only', () => {
    render(
      <HeartbeatStrip
        descriptionId='strip-description'
        heartbeats={[{ status: 1, time: '2026-10-13T01:00:00Z' }]}
      />
    )
    const description = document.querySelector('#strip-description')

    expect(description).not.toBeVisible()
    expect(description).toHaveTextContent('Latest check: Operational')
  })

  it('shows the empty label when no check has been observed', () => {
    const { container } = render(
      <HeartbeatStrip
        descriptionId='strip-description'
        emptyLabel='Not monitored'
      />
    )
    const description = document.querySelector('#strip-description')
    const caption = within(container).getByText('Not monitored', {
      selector: '[aria-hidden="true"] span',
    })
    const dot = caption.previousElementSibling
    const title = screen.getByTitle('Not monitored')

    expect(title).toBeInTheDocument()
    expect(description).toHaveTextContent('Not monitored')
    expect(dot).toHaveClass(
      'rounded-full',
      'bg-muted-foreground/75',
      'size-1.5'
    )
    expect(dot?.querySelector('svg')).toBeNull()
  })

  it('marks a stale history with the refresh warning while keeping the observed bars', () => {
    render(
      <HeartbeatStrip
        descriptionId='strip-description'
        heartbeats={[{ status: 1, time: '2026-10-13T01:00:00Z' }]}
        refreshWarning='Unable to load channel status'
      />
    )
    const description = document.querySelector('#strip-description')

    expect(screen.getAllByTitle(/ · Operational/)).toHaveLength(1)
    expect(description).toHaveTextContent(
      'Latest check: Operational / Unable to load channel status'
    )
  })
})
