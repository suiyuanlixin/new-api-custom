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

import { Card } from '@/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import type { RankingPeriod } from '../types'

const PERIODS: { id: RankingPeriod; labelKey: string }[] = [
  { id: 'today', labelKey: 'Today' },
  { id: 'week', labelKey: 'Week' },
  { id: 'month', labelKey: 'Month' },
  { id: 'year', labelKey: 'Year' },
]

type RankingsHeroProps = {
  period: RankingPeriod
  onPeriodChange: (period: RankingPeriod) => void
}

export function RankingsHero(props: RankingsHeroProps) {
  const { t } = useTranslation()

  return (
    <section className='flex min-w-0 flex-col gap-4'>
      <header>
        <Card
          data-card-hover='false'
          className='editorial-masthead gap-0 py-4 sm:py-5'
        >
          <div className='min-w-0 space-y-3'>
            <h1 className='text-3xl leading-tight font-semibold wrap-anywhere sm:text-4xl'>
              {t('Rankings')}
            </h1>
            <p className='text-muted-foreground max-w-2xl text-sm leading-7 text-pretty'>
              {t(
                'Discover the most-used models and rising vendors on the platform, updated from live usage data.'
              )}
            </p>
          </div>
        </Card>
      </header>

      <Tabs
        value={props.period}
        onValueChange={(value) => props.onPeriodChange(value as RankingPeriod)}
      >
        <TabsList
          variant='line'
          aria-label={t('Period')}
          className='border-rule max-w-full flex-wrap justify-start gap-1 border-b p-0 group-data-horizontal/tabs:h-auto'
        >
          {PERIODS.map((period) => (
            <TabsTrigger
              key={period.id}
              value={period.id}
              className='min-h-8 rounded-none px-3 group-data-horizontal/tabs:after:bottom-0'
            >
              {t(period.labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </section>
  )
}
