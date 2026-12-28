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
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'

import { Progress } from '@/components/ui/progress'
import { formatChartQuota } from '@/features/dashboard/lib/charts'
import type { ChartRank } from '@/features/dashboard/types'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

interface RankingRowsProps {
  label: string
  metric: 'count' | 'quota'
  rows: ChartRank[]
}

const rowStyle =
  'rounded-tile col-span-full grid min-w-0 grid-cols-subgrid items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm sm:px-4 sm:py-3'

export function RankingRows(props: RankingRowsProps) {
  const { i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const aggregate = props.rows.find((row) => row.aggregate)
  const entries = props.rows.filter((row) => !row.aggregate)
  const maximum = Math.max(1, ...props.rows.map((row) => row.value))
  return (
    <div className='@container/ranking'>
      <div className='grid min-w-0 grid-cols-[auto_minmax(0,1fr)_fit-content(45%)] gap-x-3 gap-y-2 @xl/ranking:grid-cols-[auto_minmax(0,1fr)_minmax(0,2fr)_fit-content(28%)]'>
        <ol
          aria-label={props.label}
          className='col-span-full grid grid-cols-subgrid gap-y-2'
        >
          {entries.map((row, index) => (
            <li key={row.label} className={cn(rowStyle, 'bg-muted')}>
              <span
                className='bg-secondary text-secondary-foreground rounded-control col-start-1 row-span-2 grid size-8 place-items-center text-xs font-semibold tabular-nums @xl/ranking:row-span-1'
                aria-hidden='true'
              >
                {formatNumber(index + 1, locale)}
              </span>
              <RankBar
                row={row}
                max={maximum}
                value={
                  props.metric === 'count'
                    ? formatNumber(row.value, locale)
                    : formatChartQuota(row.value, locale, 2)
                }
              />
            </li>
          ))}
        </ol>
        {aggregate && (
          <div className={cn(rowStyle, 'bg-tone-blue')}>
            <RankBar
              row={aggregate}
              max={maximum}
              value={formatNumber(aggregate.value, locale)}
            />
          </div>
        )}
      </div>
    </div>
  )
}

function RankBar(props: { row: ChartRank; max: number; value: string }) {
  return (
    <>
      <span className='col-start-2 row-start-1 min-w-0 font-medium wrap-anywhere'>
        {props.row.label}
      </span>
      <Progress
        aria-label={props.row.label}
        aria-valuetext={props.value}
        value={props.row.value}
        max={props.max}
        className='[&_[data-slot=progress-track]]:bg-secondary col-span-2 col-start-2 row-start-2 min-w-0 @xl/ranking:col-span-1 @xl/ranking:col-start-3 @xl/ranking:row-start-1 [&_[data-slot=progress-track]]:h-2'
        indicatorClassName='bg-(--rank-color)'
        style={{ '--rank-color': props.row.color } as CSSProperties}
      />
      <span className='col-start-3 row-start-1 min-w-0 text-right font-semibold wrap-anywhere tabular-nums @xl/ranking:col-start-4'>
        {props.value}
      </span>
    </>
  )
}
