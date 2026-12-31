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

import { SectionPageHeader } from '@/components/layout'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import type { RankingPeriod } from '../types'

type RankingsHeroProps = {
  period: RankingPeriod
  onPeriodChange: (period: RankingPeriod) => void
}

export function RankingsHero(props: RankingsHeroProps) {
  const { t } = useTranslation()
  const periods = [
    { id: 'today', label: t('Last 24 hours') },
    { id: 'week', label: t('Last 7 days') },
    { id: 'month', label: t('Last 30 days') },
    { id: 'year', label: t('Last 365 days') },
  ] as const

  return (
    <SectionPageHeader
      variant='hero'
      title={t('Rankings')}
      description={t(
        'Discover the most-used models and rising vendors on the platform, updated from live usage data.'
      )}
      actions={
        <Tabs
          className='min-w-0 lg:max-w-[52%] lg:shrink-0'
          value={props.period}
          onValueChange={(value) =>
            props.onPeriodChange(value as RankingPeriod)
          }
        >
          <TabsList
            aria-label={t('Period')}
            className='max-w-full flex-wrap justify-start gap-1 rounded-xl p-1 group-data-horizontal/tabs:h-auto max-sm:grid max-sm:w-full max-sm:grid-cols-2'
          >
            {periods.map((period) => (
              <TabsTrigger
                key={period.id}
                value={period.id}
                className='rounded-control data-active:bg-accent data-active:text-accent-foreground h-auto min-h-9 min-w-0 px-2 text-center text-xs wrap-anywhere whitespace-normal data-active:font-semibold max-sm:min-h-11 sm:px-3 sm:text-sm'
              >
                {period.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    />
  )
}
