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
import { Trophy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'

import { useRankingSeries } from '../hooks/use-ranking-series'
import type { ModelHistorySeries, ModelRanking, RankingPeriod } from '../types'
import { ModelLeaderboard } from './model-leaderboard'
import { RankingChart } from './ranking-chart'

type ModelsSectionProps = {
  history: ModelHistorySeries
  rows: ModelRanking[]
  period: RankingPeriod
}

export function ModelsSection(props: ModelsSectionProps) {
  const { t } = useTranslation()
  const chart = useRankingSeries(props.history.models)
  const descriptions = {
    today: t('Hourly token usage by model across the last 24 hours'),
    week: t('Daily token usage by model over the last 7 days'),
    month: t('Daily token usage by model over the last 30 days'),
    year: t('Weekly token usage by model over the last 365 days'),
  }
  return (
    <>
      <RankingChart
        kind='model'
        title={t('Top Models')}
        description={descriptions[props.period]}
        chart={chart}
        points={props.history.points}
      />
      <section className='bg-card rounded-business shadow-panel flex min-w-0 flex-col gap-3 p-2.5 pt-4 md:gap-4 md:p-3 md:pt-5'>
        <header className='flex items-center gap-3 px-1.5 md:px-2'>
          <IconBadge tone='warning'>
            <Trophy />
          </IconBadge>
          <div className='min-w-0'>
            <h2 className='text-base font-semibold'>{t('LLM Leaderboard')}</h2>
            <p className='text-muted-foreground mt-1 text-sm'>
              {t('Compare the most popular models on the platform')}
            </p>
          </div>
        </header>
        {props.rows.length === 0 ? (
          <p className='text-muted-foreground bg-muted rounded-tile p-5 text-center text-sm'>
            {t('No models match the selected filters')}
          </p>
        ) : (
          <ModelLeaderboard rows={props.rows} colors={chart.colors} />
        )}
      </section>
    </>
  )
}
