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

import {
  STACK_FIELD_END,
  STACK_FIELD_START,
} from '@visactor/vchart/esm/constant/data'
import { expect, test } from 'vitest'

import { roundedBarStyle, chartTooltipStyle } from '../vchart'

test.each([
  { start: 0, end: 20, edge: 100, radius: 6 },
  { start: 10, end: 15, edge: 79, radius: 2.25 },
  { start: 10, end: 11.75, edge: 79.5, radius: 0.75 },
  { start: 10, end: 10.25, edge: 80, radius: 0.125 },
  { start: 10, end: 10, edge: 80, radius: 0 },
  { start: -10, end: -15, edge: 121, radius: 2.25 },
])(
  'sizes the gap and corners to the painted stack segment from $start to $end',
  ({ start, end, edge, radius }) => {
    const { style } = roundedBarStyle()
    const datum = { [STACK_FIELD_START]: start, [STACK_FIELD_END]: end }
    const context = { valueToY: (n: number) => 100 - 2 * n }
    expect(style.y1(datum, context)).toBeCloseTo(edge)
    const corner = style.cornerRadius
    expect(
      typeof corner === 'function' ? corner(datum, context) : corner
    ).toBeCloseTo(radius)
  }
)

test('zero-radius preferences persist on bars and tooltip surfaces', () => {
  expect(roundedBarStyle(0).style.cornerRadius).toBe(0)
  expect(chartTooltipStyle(0).panel.border.radius).toBe(0)
})
