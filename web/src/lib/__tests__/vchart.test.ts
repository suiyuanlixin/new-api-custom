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

import { chartTooltipStyle, stackedBarStyle } from '../vchart'

function segment(start: number, end: number, radius = 10, bandwidth = 100) {
  const { style } = stackedBarStyle(radius).bar
  const datum = { [STACK_FIELD_START]: start, [STACK_FIELD_END]: end }
  const context = {
    valueToY: (n: number) => 100 - n,
    xBandwidth: () => bandwidth,
  }
  return { corner: style.cornerRadius, edge: style.y1(datum, context) }
}

test('applies one radius at every position without clipping the outer segments again', () => {
  const spec = stackedBarStyle()
  expect(spec.stack).toBe(true)
  expect(spec).not.toHaveProperty('stackCornerRadius')
  expect(spec.crosshair.xField.visible).toBe(false)
  expect(spec.bar.state.dimension_hover.fillOpacity).toBeGreaterThan(
    spec.bar.style.fillOpacity
  )
  expect(segment(0, 30)).toEqual({ corner: 8, edge: 100 })
  expect(segment(30, 60)).toEqual({ corner: 8, edge: 68 })
  expect(segment(60, 90)).toEqual({ corner: 8, edge: 38 })
  expect(segment(-30, -60)).toEqual({ corner: 8, edge: 132 })
})

test('reduces only the gap on thin and narrow segments without inflating their values', () => {
  expect(segment(30, 30)).toEqual({ corner: 8, edge: 70 })
  expect(segment(30, 30.5)).toEqual({ corner: 8, edge: 70 })
  expect(segment(30, 38).edge).toBeGreaterThan(68)
  expect(segment(30, 60, 10, 10).corner).toBe(8)
  expect(segment(30, 60, 10, 10).edge).toBe(69)
  expect(stackedBarStyle()).not.toHaveProperty('barMinHeight')
})

test('shows the rounded silhouette throughout entry and respects reduced motion', () => {
  expect(stackedBarStyle().animationAppear).toMatchObject({ preset: 'fadeIn' })
  expect(stackedBarStyle(10, true).animation).toBe(false)
})

test('zero-radius preferences persist on bars and tooltip surfaces', () => {
  expect(segment(30, 60, 0).corner).toBe(0)
  expect(chartTooltipStyle(0).panel.border.radius).toBe(0)
})
