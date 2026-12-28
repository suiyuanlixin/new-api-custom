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
import { useChartTheme } from '@/lib/use-chart-theme'

export function useDashboardChartTheme() {
  const theme = useChartTheme()
  const first = useThemeColor('--chart-1')
  const second = useThemeColor('--chart-2')
  const third = useThemeColor('--chart-3')
  const fourth = useThemeColor('--chart-4')
  const fifth = useThemeColor('--chart-5')

  // Preserve distinct colors for larger series beyond the five theme slots.
  const palette = useMemo(() => {
    const tokens = [first, second, third, fourth, fifth]
    return getDashboardChartColors(20).map(
      (fallback, index) => tokens[index] ?? fallback
    )
  }, [first, second, third, fourth, fifth])

  return { ...theme, palette }
}
