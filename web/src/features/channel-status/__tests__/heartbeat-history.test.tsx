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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'

import { HeartbeatHistory } from '../components/heartbeat-history'

it.each([
  { status: 1, label: 'Operational', color: 'bg-success', height: 'h-5' },
  { status: 0, label: 'Down', color: 'bg-destructive', height: 'h-3' },
  { status: 2, label: 'Pending', color: 'bg-warning', height: 'h-4' },
  { status: 3, label: 'Maintenance', color: 'bg-info', height: 'h-3.5' },
  {
    status: -1,
    label: 'Unknown',
    color: 'bg-muted-foreground/75',
    height: 'h-2',
  },
])(
  'keeps the $label color while emphasizing a hovered or keyboard-focused check',
  async ({ status, label, color, height }) => {
    const user = userEvent.setup()
    render(
      <HeartbeatHistory
        name='Status history'
        heartbeats={[{ status, time: '2026-10-13T01:00:00Z' }]}
      />
    )
    const check = screen.getByRole('button', {
      name: new RegExp(` · ${label}$`),
    })
    const bar = check.querySelector('span[aria-hidden="true"]')
    expect(check).toHaveClass('h-full')
    expect(bar).toHaveClass(color, height)

    await user.hover(check)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(label)
    // jsdom does not evaluate pseudo-class CSS. Guard the relevant Tailwind
    // contract without snapshotting unrelated Button layout or typography.
    expect(
      [...(bar?.classList ?? []), ...check.classList].filter((className) =>
        /(?:hover|focus-visible)(?:\/button)?:(?:bg-|opacity-)/.test(className)
      )
    ).toEqual([])
    expect(bar).toHaveClass('group-hover/button:scale-y-110')

    await user.unhover(check)
    await user.tab()
    expect(check).toHaveFocus()
    expect(bar).toHaveClass(color, 'group-focus-visible/button:scale-y-110')
  }
)
