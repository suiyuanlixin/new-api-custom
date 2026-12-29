/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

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
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { AmountDiscountVisualEditor } from '../amount-discount-visual-editor'

function AmountDiscountEditorFixture() {
  const [value, setValue] = useState('{}')

  return <AmountDiscountVisualEditor value={value} onChange={setValue} />
}

describe('amount discount precision', () => {
  it('saves and displays a three-decimal multiplier with its fractional discount', async () => {
    const user = userEvent.setup()
    render(<AmountDiscountEditorFixture />)

    await user.click(screen.getByRole('button', { name: 'Add discount tier' }))

    const amountInput = screen.getByRole('spinbutton', {
      name: /Recharge Amount/,
    })
    const discountInput = screen.getByRole('spinbutton', {
      name: 'Discount Rate',
    })

    expect(discountInput).toHaveAttribute('step', '0.001')
    expect(discountInput).toHaveAttribute('min', '0.001')

    await user.clear(amountInput)
    await user.type(amountInput, '100')
    await user.clear(discountInput)
    await user.type(discountInput, '0.955')
    await user.click(screen.getByRole('button', { name: 'Add' }))

    expect(screen.getAllByText('0.955').length).toBeGreaterThan(0)
    expect(screen.getAllByText('4.5% off').length).toBeGreaterThan(0)
  })
})
