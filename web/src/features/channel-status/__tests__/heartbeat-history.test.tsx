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
import { expect, it } from 'vitest'

import { HeartbeatHistory } from '../components/heartbeat-history'

it('lets touch users review checks in order and keeps the chosen observation across refreshes', async () => {
  const user = userEvent.setup()
  const first = { status: 1, time: '2026-10-13T01:00:00Z', ping: 0 }
  const second = { status: 0, time: '2026-10-13T01:01:00Z' }
  const third = { status: 1, time: '2026-10-13T01:02:00Z', ping: 23 }
  const { rerender } = render(
    <HeartbeatHistory name='API' heartbeats={[first, second]} />
  )
  const trigger = screen.getByRole('button', {
    name: 'Heartbeat history for API',
  })
  await user.pointer([{ keys: '[TouchA]', target: trigger }])
  const dialog = await screen.findByRole('dialog', {
    name: 'Heartbeat history for API',
  })
  expect(within(dialog).getByText('Down')).toBeVisible()
  expect(within(dialog).getByRole('button', { name: 'Next' })).toBeDisabled()
  const previous = within(dialog).getByRole('button', { name: 'Previous' })
  await user.click(previous)
  expect(within(dialog).getByText('Response time: 0 ms')).toBeVisible()
  expect(previous).toBeDisabled()
  rerender(<HeartbeatHistory name='API' heartbeats={[first, second, third]} />)
  expect(dialog.querySelector('time')).toHaveAttribute('datetime', first.time)
  rerender(<HeartbeatHistory name='API' heartbeats={[second, third]} />)
  expect(dialog.querySelector('time')).toHaveAttribute('datetime', third.time)
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(trigger).toHaveFocus()
})

it.each([
  { status: 1, label: 'Operational', color: 'bg-success' },
  { status: 0, label: 'Down', color: 'bg-destructive' },
  { status: 2, label: 'Pending', color: 'bg-warning' },
  { status: 3, label: 'Maintenance', color: 'bg-info' },
  { status: -1, label: 'Unknown', color: 'bg-muted-foreground/40' },
])(
  'keeps the $label color while emphasizing a hovered or keyboard-focused check',
  async ({ status, label, color }) => {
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

    await user.hover(check)
    expect(await screen.findByRole('tooltip')).toHaveTextContent(label)
    // jsdom does not evaluate pseudo-class CSS. Guard the relevant Tailwind
    // contract without snapshotting unrelated Button layout or typography.
    expect(
      [...check.classList].filter((className) =>
        /(?:hover|focus-visible):(?:bg-|opacity-)/.test(className)
      )
    ).toEqual([])
    const bar = check.querySelector('[aria-hidden=true]')
    expect(check).toHaveClass('h-8', 'group/check')
    expect(bar).toHaveClass(color, 'group-hover/check:scale-y-110')

    await user.unhover(check)
    await user.tab()
    expect(check).toHaveFocus()
    expect(bar).toHaveClass(color, 'group-focus-visible/check:scale-y-110')
  }
)
