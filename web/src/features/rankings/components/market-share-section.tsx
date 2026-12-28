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
import { Building2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'
import { getLobeIcon } from '@/lib/lobe-icon'

import { useRankingSeries } from '../hooks/use-ranking-series'
import { formatShare, formatTokens } from '../lib/format'
import type { RankingPeriod, VendorRanking, VendorShareSeries } from '../types'
import { VendorLink } from './entity-links'
import { RankingChart } from './ranking-chart'
import { RankingRow } from './ranking-row'

const MAX_VENDORS_IN_LIST = 12

type MarketShareSectionProps = {
  history: VendorShareSeries
  rows: VendorRanking[]
  period: RankingPeriod
}

export function MarketShareSection(props: MarketShareSectionProps) {
  const { t } = useTranslation()
  const chart = useRankingSeries(props.history.vendors)
  const visible = props.rows.slice(0, MAX_VENDORS_IN_LIST)
  const descriptions = {
    today: t('Token share by model author across the last 24 hours'),
    week: t('Daily token share by vendor over the last 7 days'),
    month: t('Daily token share by vendor over the last 30 days'),
    year: t('Weekly token share by vendor over the last 365 days'),
  }
  return (
    <>
      <RankingChart
        kind='vendor'
        title={t('Market Share')}
        description={descriptions[props.period]}
        chart={chart}
        points={props.history.points}
      />
      <section className='bg-card rounded-business shadow-panel flex min-w-0 flex-col gap-3 p-2.5 pt-4 md:gap-4 md:p-3 md:pt-5'>
        <header className='flex items-center gap-3 px-1.5 md:px-2'>
          <IconBadge tone='primary'>
            <Building2 />
          </IconBadge>
          <div className='min-w-0'>
            <h2 className='text-base font-semibold'>{t('By model author')}</h2>
            <p className='text-muted-foreground mt-1 text-sm'>
              {t('Vendors ranked by aggregated token volume')}
            </p>
          </div>
        </header>
        {visible.length === 0 ? (
          <p className='text-muted-foreground bg-muted rounded-tile p-5 text-center text-sm'>
            {t('No vendor data available')}
          </p>
        ) : (
          <ol
            aria-label={t('By model author')}
            className='grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-2'
          >
            {visible.map((row) => (
              <RankingRow
                rank={row.rank}
                key={row.vendor}
                color={
                  chart.colors.get(row.vendor) ?? chart.colors.get('Others')
                }
              >
                {row.vendor_icon && (
                  <span className='shrink-0' aria-hidden='true'>
                    {getLobeIcon(row.vendor_icon, 20)}
                  </span>
                )}
                <VendorLink
                  vendor={row.vendor}
                  className='min-w-0 flex-1 truncate text-sm font-semibold'
                />
                <div className='shrink-0 text-right font-mono tabular-nums'>
                  <div className='text-sm font-semibold'>
                    {formatTokens(row.total_tokens)}
                  </div>
                  <div className='text-muted-foreground mt-1 text-xs'>
                    {formatShare(row.share)}
                  </div>
                </div>
              </RankingRow>
            ))}
          </ol>
        )}
      </section>
    </>
  )
}
