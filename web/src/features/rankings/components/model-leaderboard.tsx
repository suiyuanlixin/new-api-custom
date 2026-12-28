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
import { useTranslation } from 'react-i18next'

import { getLobeIcon } from '@/lib/lobe-icon'

import { formatTokens } from '../lib/format'
import type { ModelRanking } from '../types'
import { ModelLink, VendorLink } from './entity-links'
import { GrowthText } from './growth-text'
import { RankingRow } from './ranking-row'

type ModelLeaderboardProps = {
  rows: ModelRanking[]
  colors?: ReadonlyMap<string, string>
  variant?: 'default' | 'compact'
  limit?: number
}

export function ModelLeaderboard(props: ModelLeaderboardProps) {
  const { t } = useTranslation()
  const rows = props.limit ? props.rows.slice(0, props.limit) : props.rows
  const compact = props.variant === 'compact'
  if (!rows.length) return null

  return (
    <ol
      aria-label={t('LLM Leaderboard')}
      className='grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-2'
    >
      {rows.map((row) => (
        <RankingRow
          rank={row.rank}
          key={row.model_name}
          color={
            props.colors?.get(row.model_name) ?? props.colors?.get('Others')
          }
        >
          {row.vendor_icon && (
            <span aria-hidden='true' className='shrink-0'>
              {getLobeIcon(row.vendor_icon, compact ? 20 : 22)}
            </span>
          )}
          <div className='min-w-0 flex-1'>
            <ModelLink
              modelName={row.model_name}
              className={
                compact
                  ? 'block truncate font-mono text-xs font-medium'
                  : 'block truncate font-mono text-sm font-semibold'
              }
            />
            <VendorLink
              vendor={row.vendor}
              className='text-muted-foreground mt-1 block w-fit max-w-full truncate text-xs'
            />
          </div>
          <div className='shrink-0 text-right'>
            <div className='font-mono text-sm font-semibold tabular-nums'>
              {formatTokens(row.total_tokens)}{' '}
              {!compact && (
                <span className='text-muted-foreground text-xs font-normal max-sm:sr-only'>
                  {t('tokens')}
                </span>
              )}
            </div>
            <GrowthText value={row.growth_pct} className='text-xs' />
          </div>
        </RankingRow>
      ))}
    </ol>
  )
}
