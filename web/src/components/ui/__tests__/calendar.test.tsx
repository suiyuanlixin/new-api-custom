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
import { expect, it, vi } from 'vitest'

import { Calendar } from '../calendar'

it('separates single dates and weekday columns while selecting another day', async () => {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  const today = new Date(2026, 6, 14)
  render(
    <Calendar
      mode='single'
      defaultMonth={today}
      today={today}
      selected={today}
      onSelect={onSelect}
    />
  )
  const selected = screen.getByText('14')
  expect(selected).toHaveAttribute('data-selected-single', 'true')
  expect(selected.closest('td')).not.toHaveClass(
    'data-[selected=true]:rounded-none'
  )
  for (const row of screen.getAllByRole('row')) {
    expect(row).toHaveClass('gap-x-1')
  }
  selected.focus()
  await user.keyboard('{ArrowRight}')
  expect(screen.getByText('15')).toHaveFocus()
  expect(selected).toHaveAttribute('data-selected-single', 'true')
  await user.keyboard('{Enter}')
  expect(onSelect.mock.calls[0][0]).toEqual(new Date(2026, 6, 15))
})

it('keeps selected dates connected across the middle of a range', () => {
  const from = new Date(2026, 6, 13)
  const to = new Date(2026, 6, 15)
  render(<Calendar mode='range' defaultMonth={from} selected={{ from, to }} />)
  for (const row of screen.getAllByRole('row')) {
    expect(row).not.toHaveClass('gap-x-1')
  }
  expect(screen.getByText('13')).toHaveAttribute('data-range-start', 'true')
  expect(screen.getByText('14')).toHaveAttribute('data-range-middle', 'true')
  expect(screen.getByText('15')).toHaveAttribute('data-range-end', 'true')
})
