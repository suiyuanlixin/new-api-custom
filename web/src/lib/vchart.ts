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
import type { ISeries } from '@visactor/vchart/esm/series/interface'

export const VCHART_OPTION = {
  // 与老前端保持一致（浏览器环境渲染优化）
  mode: 'desktop-browser',
} as const

export const MAX_STACK_SEGMENTS = 4
const BAR_WIDTH_PERCENT = 80
const SEGMENT_GAP_PX = 2
// Subtracting scaled fractional shares can put an exact boundary a few
// floating-point steps below the cutoff. Only relax the visibility test.
const PIXEL_TOLERANCE = 1e-9

type BarDatum = Record<string, unknown>
type BarContext = {
  valueToY: (value: number) => number
  xBandwidth: () => number
  getRegion?: () => { getSeries: () => Pick<ISeries, 'getStackData'>[] }
}

function segmentGeometry(datum: BarDatum, context: BarContext) {
  const start = Number(datum[STACK_FIELD_START] ?? 0)
  const base = context.valueToY(start)
  const delta = context.valueToY(Number(datum[STACK_FIELD_END] ?? start)) - base
  return { start, base, delta }
}

function segmentLayout(datum: BarDatum, context: BarContext, diameter: number) {
  const { start, base, delta } = segmentGeometry(datum, context)
  const width = (context.xBandwidth() * BAR_WIDTH_PERCENT) / 100
  // Preserve the thin-mark cutoff for small or square theme corners.
  const minimum =
    Math.max(diameter, 6, Math.min(8, width / 3)) - PIXEL_TOLERANCE
  if (start === 0 || Math.abs(delta) < minimum) {
    return {
      y: Math.round(base + delta),
      y1: Math.round(base),
      visible: Math.abs(delta) >= minimum,
    }
  }
  const stack = context.getRegion?.().getSeries()[0]?.getStackData()
  const column = stack?.nodes[String(datum[STACK_FIELD_KEY])]
  const baseline = context.valueToY(0)
  let inner = base
  if (column && 'values' in column) {
    inner = baseline
    for (const row of column.values) {
      const end = Number(row[STACK_FIELD_END])
      // Positive and negative stacks each start at zero.
      if (
        Math.sign(end) !== Math.sign(start) ||
        Math.abs(end) > Math.abs(start)
      ) {
        continue
      }
      const previous = segmentGeometry(row, context)
      // The first visible slice starts at zero even if earlier ones were hidden.
      const gap = inner === baseline ? 0 : SEGMENT_GAP_PX
      if (Math.abs(previous.delta) >= minimum + gap) inner += previous.delta
    }
  }
  // Snap the shared boundary before reserving the gap. Rounding the heights
  // individually would accumulate error and move the top of the column.
  const gap = inner === baseline ? 0 : SEGMENT_GAP_PX
  return {
    y: Math.round(inner + delta),
    y1: Math.round(inner) + Math.sign(delta) * gap,
    visible: Math.abs(delta) >= minimum + gap,
  }
}

export function stackedBarStyle(radius = 10, reducedMotion = false) {
  const cornerRadius = Math.max(0, Math.min(8, radius))
  const diameter = Math.ceil(cornerRadius * 2)
  return {
    stack: true,
    barWidth: `${BAR_WIDTH_PERCENT}%`,
    barMaxWidth: 96,
    crosshair: { xField: { visible: false } },
    animation: !reducedMotion,
    animationAppear: { preset: 'fadeIn' as const, duration: 280 },
    animationUpdate: false,
    bar: {
      style: {
        cornerRadius,
        // Keep filtered values in the dimension tooltip and totals.
        visible: (datum: BarDatum, context: BarContext) =>
          segmentLayout(datum, context, diameter).visible,
        y: (datum: BarDatum, context: BarContext) =>
          segmentLayout(datum, context, diameter).y,
        y1: (datum: BarDatum, context: BarContext) =>
          segmentLayout(datum, context, diameter).y1,
        lineWidth: 0,
        fillOpacity: 0.92,
      },
      state: {
        dimension_hover: { fillOpacity: 1, lineWidth: 0 },
        selected: { fillOpacity: 1, lineWidth: 0 },
      },
    },
  }
}

export function chartTooltipStyle(radius = 10) {
  return {
    panel: {
      padding: 12,
      backgroundColor: 'var(--popover)',
      border: { width: 0, radius: Math.round(radius * 1.6) },
      shadow: {
        x: 0,
        y: 5,
        blur: 18,
        spread: 0,
        color: 'rgba(15, 28, 44, 0.14)',
      },
    },
    titleLabel: {
      fill: 'var(--popover-foreground)',
      fontSize: 13,
      fontWeight: 600,
    },
    keyLabel: { fill: 'var(--muted-foreground)', fontSize: 12, maxWidth: 176 },
    valueLabel: {
      fill: 'var(--popover-foreground)',
      fontSize: 12,
      textAlign: 'right' as const,
      fontWeight: 600,
    },
    spaceRow: 6,
    shape: { size: 8, spacing: 6, shapeType: 'circle' },
  }
}
