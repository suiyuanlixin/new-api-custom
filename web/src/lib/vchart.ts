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

function stackSegment(
  datum: Record<string, unknown>,
  context: Record<string, unknown>
) {
  const scale = context.valueToY as (value: number) => number
  const start = Number(datum[STACK_FIELD_START] ?? 0)
  const bottom = scale(start)
  const delta = scale(Number(datum[STACK_FIELD_END] ?? start)) - bottom
  const height = Math.abs(delta)
  // Open the inner gap gradually between 2 and 5px. Never move the baseline.
  const gap = start === 0 ? 0 : Math.min(1, Math.max(0, (height - 2) / 3))
  return { y1: bottom + Math.sign(delta) * gap, height: height - gap }
}

export function roundedBarStyle(radius = 10) {
  const maxRadius = Math.min(6, Math.max(0, radius))
  const cornerRadius = (
    datum: Record<string, unknown>,
    context: Record<string, unknown>
  ) => {
    // Leave a straight side even on short segments, instead of a full pill.
    return Math.min(maxRadius, stackSegment(datum, context).height / 4)
  }
  return {
    style: {
      cornerRadius: maxRadius === 0 ? 0 : cornerRadius,
      lineWidth: 0,
      fillOpacity: 0.92,
      y1: (datum: Record<string, unknown>, context: Record<string, unknown>) =>
        stackSegment(datum, context).y1,
    },
    state: {
      hover: { fillOpacity: 1, lineWidth: 0 },
      selected: { fillOpacity: 1, lineWidth: 0 },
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
