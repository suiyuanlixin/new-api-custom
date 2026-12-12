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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { StatusBadge } from '../status-badge'

it('copies the full identifier with the keyboard without activating its containing row', async () => {
  const user = userEvent.setup()
  const copy = vi.spyOn(navigator.clipboard, 'writeText')
  const openRow = vi.fn()
  render(
    <div onClick={openRow}>
      <StatusBadge label='Task #27' copyText='task-27' />
    </div>
  )

  const button = screen.getByRole('button', { name: 'Copy Task #27' })
  await user.tab()
  expect(button).toHaveFocus()
  await user.keyboard('{Enter}')
  await waitFor(() => expect(copy).toHaveBeenCalledWith('task-27'))
  expect(openRow).not.toHaveBeenCalled()
  expect(button).toHaveAccessibleName('Copied')
})

it('leaves a status out of the tab order and never writes it to the clipboard', async () => {
  const user = userEvent.setup()
  const copy = vi.spyOn(navigator.clipboard, 'writeText')
  render(<StatusBadge label='Healthy' variant='success' showDot />)

  const status = screen.getByText('Healthy')
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  await user.click(status)
  expect(copy).not.toHaveBeenCalled()
})

it('exposes a badge with a non-copy action as a native button', async () => {
  const user = userEvent.setup()
  const open = vi.fn()
  render(<StatusBadge label='Pending updates' onClick={open} />)

  await user.tab()
  expect(screen.getByRole('button', { name: 'Pending updates' })).toHaveFocus()
  await user.keyboard(' ')
  expect(open).toHaveBeenCalledOnce()
})
