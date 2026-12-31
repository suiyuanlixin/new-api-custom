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

import { Checkbox } from '../checkbox'

it('leaves a visible outline and an empty center when unchecked', () => {
  render(<Checkbox aria-label='Select row' />)
  const item = screen.getByRole('checkbox')
  expect(item).not.toBeChecked()
  expect(item).toHaveClass('border-2', 'border-choice')
  expect(item).not.toHaveClass('bg-choice')
})

it('distinguishes a partial selection from all rows selected by keyboard', async () => {
  const user = userEvent.setup()
  const onCheckedChange = vi.fn()
  const { rerender } = render(
    <Checkbox
      aria-label='Select all'
      checked={false}
      indeterminate
      onCheckedChange={onCheckedChange}
    />
  )
  const checkbox = screen.getByRole('checkbox', { name: 'Select all' })
  expect(checkbox).toBePartiallyChecked()
  const partialMark = checkbox.querySelector('svg')?.innerHTML
  expect(partialMark).toBeTruthy()
  await user.tab()
  await user.keyboard(' ')
  expect(onCheckedChange.mock.calls[0][0]).toBe(true)

  rerender(<Checkbox aria-label='Select all' checked />)
  expect(checkbox).toBeChecked()
  const selectedMark = checkbox.querySelector('svg')?.innerHTML
  expect(selectedMark).toBeTruthy()
  expect(selectedMark).not.toBe(partialMark)
})
