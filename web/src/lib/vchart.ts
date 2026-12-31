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

export const VCHART_OPTION = {
  // 与老前端保持一致（浏览器环境渲染优化）
  mode: 'desktop-browser',
} as const

export const MAX_STACK_SEGMENTS = 4
const BAR_WIDTH_PERCENT = 80

// Measure after scale and legend changes. Reserve a gap only at the inner
// edge, leaving the baseline, subpixel marks and the column total intact.
function segmentInnerEdge(
  datum: Record<string, unknown>,
  context: Record<string, unknown>
) {
  const scale = context.valueToY as (value: number) => number
  const start = Number(datum[STACK_FIELD_START] ?? 0)
  const base = scale(start)
  if (start === 0) return base
  const delta = scale(Number(datum[STACK_FIELD_END] ?? start)) - base
  const height = Math.abs(delta)
  if (height <= 4) return base
  const bandwidth = context.xBandwidth as () => number
  const width = (bandwidth() * BAR_WIDTH_PERCENT) / 100
  const gap = Math.min(2, width / 8, (height - 4) * 0.2)
  return base + Math.sign(delta) * gap
}

export function stackedBarStyle(radius = 10, reducedMotion = false) {
  return {
    stack: true,
    barWidth: `${BAR_WIDTH_PERCENT}%`,
    barMaxWidth: 96,
    crosshair: { xField: { visible: false } },
    animation: !reducedMotion,
    animationAppear: { preset: 'fadeIn' as const, duration: 280 },
    bar: {
      style: {
        cornerRadius: Math.max(0, Math.min(8, radius)),
        y1: segmentInnerEdge,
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
