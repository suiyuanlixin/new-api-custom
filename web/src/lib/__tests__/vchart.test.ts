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

test('only insets interior stack edges, leaving thin values and the baseline intact', () => {
  const { style } = roundedBarStyle(10)
  const y1 = (start: number, end: number) =>
    style.y1(
      { [STACK_FIELD_START]: start, [STACK_FIELD_END]: end },
      { valueToY: (n: number) => 100 - n }
    )
  expect(y1(0, 20)).toBe(100)
  expect(y1(20, 30)).toBe(79)
  expect(y1(30, 30.5)).toBe(70)
  expect(y1(30, 30)).toBe(70)
  expect(style.cornerRadius).toBe(6)
})

test('zero-radius preferences persist on bars and tooltip surfaces', () => {
  expect(roundedBarStyle(0).style.cornerRadius).toBe(0)
  expect(chartTooltipStyle(0).panel.border.radius).toBe(0)
})
