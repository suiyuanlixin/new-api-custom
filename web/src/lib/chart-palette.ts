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
import { chartSeriesTokens } from './colors'
import { resolveThemeColor, useThemeValue } from './theme-color'

export interface ChartPalette {
  series: readonly string[]
  other: string
  ink: string
  axis: string
  grid: string
}

// Small no-DOM fallback for pure chart builders. In the browser the full
// series, including named presets, always comes from the active CSS tokens.
export const fallbackChartPalette: ChartPalette = {
  series: ['#326a80', '#b36140', '#50816b', '#826494', '#99742c'],
  other: '#77818b',
  ink: '#17212e',
  axis: '#526174',
  grid: '#b0becd',
}

function readChartPalette(): ChartPalette {
  const style = getComputedStyle(document.body)
  const color = (token: string, fallback: string) => {
    const value = style.getPropertyValue(token).trim()
    if (!value) return fallback
    // VChart parses hex/rgb directly, but not preset oklch/color-mix values.
    return value.startsWith('#')
      ? value
      : (resolveThemeColor(token) ?? fallback)
  }
  return {
    series: chartSeriesTokens.map((token, i) =>
      color(
        token,
        fallbackChartPalette.series[i % fallbackChartPalette.series.length]
      )
    ),
    other: color('--chart-other', fallbackChartPalette.other),
    ink: color('--foreground', fallbackChartPalette.ink),
    axis: color('--muted-foreground', fallbackChartPalette.axis),
    grid: color('--border', fallbackChartPalette.grid),
  }
}

export function useChartPalette(): ChartPalette {
  return useThemeValue(readChartPalette) ?? fallbackChartPalette
}

/** Fix a domain before VChart sees sparse/out-of-order points. The rollup
 * never takes a categorical slot, regardless of how many series are present. */
export function chartSeriesColors(
  names: string[],
  palette: ChartPalette,
  other?: string
): Record<string, string> {
  const domain = [...new Set(names)].filter((name) => name !== other).sort()
  const colors: Record<string, string> = Object.create(null)
  domain.forEach((name, index) => {
    colors[name] = palette.series[index % palette.series.length]
  })
  if (other !== undefined) colors[other] = palette.other
  return colors
}
