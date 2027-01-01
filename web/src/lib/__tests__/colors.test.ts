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
import { describe, expect, it } from 'vitest'

import { getBgColorClass } from '../colors'

describe('API route indicators and settings swatches', () => {
  it.each([
    ['blue', 'bg-chart-1'],
    ['purple', 'bg-chart-3'],
    ['green', 'bg-success'],
    ['slate', 'bg-neutral'],
  ])('uses a theme color for the %s route', (color, expected) => {
    expect(getBgColorClass(color)).toBe(expected)
  })

  it.each([undefined, '', 'unknown', 'constructor'])(
    'falls back to the theme blue for %s',
    (color) => {
      expect(getBgColorClass(color)).toBe('bg-chart-1')
    }
  )
})
