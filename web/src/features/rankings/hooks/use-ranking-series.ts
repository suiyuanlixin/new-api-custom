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

import { useDashboardChartTheme } from '@/features/dashboard/hooks/use-dashboard-chart-theme'
import { useThemeColor } from '@/lib/theme-color'

type RankingSeries = { name: string; total: number; share?: number }

export function useRankingSeries(series: RankingSeries[]) {
  const theme = useDashboardChartTheme()
  const neutral = useThemeColor('--neutral') ?? theme.textColor
  const colors = useMemo(
    () =>
      new Map(
        series.map(({ name }, index) => [
          name,
          name === 'Others' && neutral
            ? neutral
            : theme.palette[index % theme.palette.length],
        ])
      ),
    [neutral, series, theme.palette]
  )
  return { ...theme, colors, series }
}
