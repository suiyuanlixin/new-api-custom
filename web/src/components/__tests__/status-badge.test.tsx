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
import { expect, it } from 'vitest'

import { StatusBadge } from '../status-badge'

it.each([
  ['purple', 'text-label-violet', 'bg-chart-3'],
  ['violet', 'text-label-violet', 'bg-chart-3'],
  ['lime', 'text-success', 'bg-success'],
] as const)(
  'keeps the %s label and dot in the same color family',
  (variant, label, dot) => {
    render(
      <StatusBadge label='Group' variant={variant} showDot copyable={false} />
    )
    const badge = screen.getByText('Group').closest('[data-slot=status-badge]')
    expect(badge).toHaveClass(label)
    expect(badge?.querySelector('[aria-hidden=true]')).toHaveClass(dot)
  }
)
