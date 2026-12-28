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

import { getDashboardChartColors } from '@/features/dashboard/lib/charts'
import { useThemeColor } from '@/lib/theme-color'
import { useThemeRadiusPx } from '@/lib/theme-radius'
import { useChartTheme } from '@/lib/use-chart-theme'

// The presets define five colors. Keep extended series legible on both
// surfaces without falling back to the chart library's neon colors.
const EXTENDED_PALETTE = {
  light: [
    '#62865a',
    '#568db0',
    '#ce846d',
    '#8d77aa',
    '#ab963e',
    '#377276',
    '#9c6176',
    '#647598',
    '#a47b58',
    '#579e8d',
    '#80659a',
    '#c99052',
    '#73894b',
    '#697c85',
    '#965e51',
  ],
  dark: [
    '#9acc91',
    '#6faace',
    '#efa393',
    '#9f8ed0',
    '#dec974',
    '#58abae',
    '#c8859e',
    '#869fcc',
    '#c9986b',
    '#95cfba',
    '#c599cd',
    '#f2c691',
    '#b0bf7b',
    '#96a7b7',
    '#d68775',
  ],
}

export function useDashboardChartTheme() {
  const theme = useChartTheme()
  const chartRadius = useThemeRadiusPx()
  const textColor = useThemeColor('--muted-foreground')
  const first = useThemeColor('--chart-1')
  const second = useThemeColor('--chart-2')
  const third = useThemeColor('--chart-3')
  const fourth = useThemeColor('--chart-4')
  const fifth = useThemeColor('--chart-5')

  // Preserve distinct colors for larger series beyond the five theme slots.
  const palette = useMemo(() => {
    const tokens = [first, second, third, fourth, fifth]
    const fallback = getDashboardChartColors(5)
    return [
      ...tokens.map((token, index) => token ?? fallback[index]),
      ...EXTENDED_PALETTE[theme.resolvedTheme === 'dark' ? 'dark' : 'light'],
    ]
  }, [first, second, third, fourth, fifth, theme.resolvedTheme])

  return { ...theme, palette, chartRadius, textColor }
}
