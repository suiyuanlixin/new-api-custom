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
  STACK_FIELD_KEY,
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

function stackColumn(
  ranges: [number, number][],
  valueToY: (value: number) => number
) {
  const values = ranges.map(([start, end]) => ({
    [STACK_FIELD_KEY]: 'day',
    [STACK_FIELD_START]: start,
    [STACK_FIELD_END]: end,
  }))
  const context = {
    valueToY,
    xBandwidth: () => 40,
    getRegion: () => ({
      getSeries: () => [
        { getStackData: () => ({ nodes: { day: { values } } }) },
      ],
    }),
  }
  return { values, context }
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

test('reserves the full corner diameter after the gap at the current scale', () => {
  const visible = (start: number, end: number, zoom = 1, radius = 8) =>
    stackedBarStyle(radius).bar.style.visible(
      { [STACK_FIELD_START]: start, [STACK_FIELD_END]: end },
      {
        valueToY: (value: number) => 200 - value * zoom,
        xBandwidth: () => 10,
      }
    )

  expect(visible(0, 0)).toBe(false)
  expect(visible(0, 15.99)).toBe(false)
  expect(visible(0, 16)).toBe(true)
  expect(visible(30, 47.99)).toBe(false)
  expect(visible(30, 48)).toBe(true)
  expect(visible(-30, -47)).toBe(false)
  expect(visible(-30, -39, 2)).toBe(true)
  expect(visible(30, 41, 1, 5)).toBe(false)
  expect(visible(30, 42, 1, 5)).toBe(true)
  expect(visible(0, 0, 1, 0)).toBe(false)
})

test('keeps an exact 9% slice and the gap above it at either position on a 200px scale', () => {
  const { style } = stackedBarStyle().bar
  for (const start of [0.4, 0.7]) {
    const middle = start + 0.09
    const { values, context } = stackColumn(
      [
        [0, start],
        [start, middle],
        [middle, 1],
      ],
      (value) => 200 - value * 200
    )
    const edge = style.y(values[1], context)
    expect(style.visible(values[1], context)).toBe(true)
    expect(style.y1(values[1], context) - edge).toBe(16)
    expect(edge - style.y1(values[2], context)).toBe(2)
    expect(style.y(values[2], context)).toBe(0)
  }
})

test.each([
  { bandwidth: 40, direction: 1 },
  { bandwidth: 10, direction: 1 },
  { bandwidth: 40, direction: -1 },
])(
  'keeps two pixels between short and tall segments at bandwidth $bandwidth and direction $direction',
  ({ bandwidth, direction }) => {
    const { style } = stackedBarStyle().bar
    const context = {
      valueToY: (n: number) => 100 - n,
      xBandwidth: () => bandwidth,
    }
    const values = [0, 16.25, 34.25, 69.75, 88.25]
    let previousEdge = 100
    for (let i = 1; i < values.length; i++) {
      const datum = {
        [STACK_FIELD_START]: direction * values[i - 1],
        [STACK_FIELD_END]: direction * values[i],
      }
      expect(style.visible(datum, context)).toBe(true)
      const edge = style.y1(datum, context)
      expect(edge).toBe(i === 1 ? 100 : previousEdge - direction * 2)
      previousEdge = style.y(datum, context)
      expect(Math.abs(edge - previousEdge)).toBeGreaterThanOrEqual(16)
      expect(Number.isInteger(previousEdge)).toBe(true)
    }
    expect(previousEdge).toBe(100 - direction * 88)
  }
)

test('closes holes from hidden segments without stretching adjacent values', () => {
  const { style } = stackedBarStyle().bar
  const { values, context } = stackColumn(
    [
      [0, 4],
      [4, 20],
      [20, 37],
      [37, 55],
      [0, -2],
      [-2, -18],
    ],
    (value) => 100 - value
  )
  const bounds = (i: number) => [
    style.y1(values[i], context),
    style.y(values[i], context),
  ]
  expect(values.map((row) => style.visible(row, context))).toEqual([
    false,
    true,
    false,
    true,
    false,
    true,
  ])
  expect(bounds(1)).toEqual([100, 84])
  expect(bounds(3)).toEqual([82, 66])
  expect(bounds(5)).toEqual([100, 116])
})

test('shows the rounded silhouette throughout entry and respects reduced motion', () => {
  expect(stackedBarStyle().animationAppear).toMatchObject({ preset: 'fadeIn' })
  expect(stackedBarStyle().animationUpdate).toBe(false)
  expect(stackedBarStyle(10, true).animation).toBe(false)
})

test('zero-radius preferences persist on bars and tooltip surfaces', () => {
  expect(segment(30, 60, 0).corner).toBe(0)
  expect(chartTooltipStyle(0).panel.border.radius).toBe(0)
})
