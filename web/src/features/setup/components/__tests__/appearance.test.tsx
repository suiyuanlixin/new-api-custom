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
import { expect, it, vi } from 'vitest'

import { DatabaseStep } from '../database-step'
import { StepNavigation } from '../step-navigation'

it.each([
  ['sqlite', 'bg-tone-orange'],
  ['postgres', 'bg-tone-blue'],
  ['mysql', 'bg-tone-green'],
])(
  'uses the theme notice for %s with a readable database label',
  (db, tone) => {
    render(
      <DatabaseStep
        status={{ status: false, root_init: false, database_type: db }}
      />
    )
    expect(screen.getByRole('alert')).toHaveClass(tone)
    expect(screen.getByText('Detected database').parentElement).toHaveClass(
      'min-w-0',
      'wrap-anywhere'
    )
  }
)

it('allows long translated step labels to wrap while initialization is pending', () => {
  render(
    <StepNavigation
      currentStep={3}
      totalSteps={4}
      isSubmitting
      onBack={vi.fn()}
      onNext={vi.fn()}
      onSubmit={vi.fn()}
    />
  )
  const buttons = screen.getAllByRole('button')
  expect(buttons).toHaveLength(2)
  for (const b of buttons) {
    expect(b).toBeDisabled()
    expect(b.parentElement).toHaveClass('max-sm:flex-col-reverse')
  }
})
