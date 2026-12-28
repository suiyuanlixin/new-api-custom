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

import { InputGroup, InputGroupButton, InputGroupInput } from '../input-group'

it('keeps the field readable and editable when only its accessory is disabled', async () => {
  render(
    <InputGroup>
      <InputGroupInput aria-label='Prompt' />
      <InputGroupButton disabled>Send</InputGroupButton>
    </InputGroup>
  )
  const group = screen.getByRole('group')
  expect(group).not.toHaveClass('has-disabled:opacity-50')
  expect(group).toHaveClass(
    'bg-field',
    'rounded-control',
    'has-[[data-slot=input-group-control]:disabled]:opacity-50'
  )
  const field = screen.getByRole('textbox', { name: 'Prompt' })
  await userEvent.setup().type(field, 'Hello')
  expect(field).toHaveValue('Hello')
  expect(field).toHaveFocus()
  expect(screen.getByRole('button')).toHaveClass('rounded-sm')
  expect(screen.getByRole('button')).toBeDisabled()
})
