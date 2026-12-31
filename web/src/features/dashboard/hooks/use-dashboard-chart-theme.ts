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
import { useMemo } from 'react'

import { useThemeCustomization } from '@/context/theme-customization-provider'
import { CHART_COLORS, DARK_CHART_COLORS } from '@/lib/colors'
import { useThemeColor } from '@/lib/theme-color'
import { useThemeRadiusPx } from '@/lib/theme-radius'
import { useChartTheme } from '@/lib/use-chart-theme'

// Keep the same series colors in the stacked bars, legends and model rankings.
const MODEL_COLORS = {
  light: [
    '#5279aa',
    '#72a8bb',
    '#9a90c1',
    '#b3c7e1',
    '#758bc4',
    '#88b7aa',
    '#98afd1',
    '#c797ad',
    '#867eac',
    '#91becd',
  ],
  dark: [
    '#7296c1',
    '#81b4bd',
    '#a192c0',
    '#74879f',
    '#9eaadb',
    '#75a89c',
    '#8aabca',
    '#c397ac',
    '#9488af',
    '#9bbbc6',
  ],
}

export function useDashboardChartTheme(
  series: 'models' | 'default' = 'default'
) {
  const theme = useChartTheme()
  const { customization, defaults } = useThemeCustomization()
  const modelColors =
    series === 'models' && customization.preset === defaults.preset
  const chartRadius = useThemeRadiusPx()
  const textColor = useThemeColor('--muted-foreground')
  const first = useThemeColor('--chart-1')
  const second = useThemeColor('--chart-2')
  const third = useThemeColor('--chart-3')
  const fourth = useThemeColor('--chart-4')
  const fifth = useThemeColor('--chart-5')

  // Preserve distinct colors for larger series beyond the five theme slots.
  const palette = useMemo(() => {
    const tokens = modelColors
      ? MODEL_COLORS[theme.resolvedTheme]
      : [first, second, third, fourth, fifth]
    const colors =
      theme.resolvedTheme === 'dark' ? DARK_CHART_COLORS : CHART_COLORS
    return colors.map((color, index) => tokens[index] ?? color)
  }, [first, second, third, fourth, fifth, theme.resolvedTheme, modelColors])

  return { ...theme, palette, chartRadius, textColor }
}
