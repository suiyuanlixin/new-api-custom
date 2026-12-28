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
import {
  ArrowDownRight,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { IconBadge } from '@/components/ui/icon-badge'
import { getLobeIcon } from '@/lib/lobe-icon'
import { cn } from '@/lib/utils'

import type { RankingMover } from '../types'
import { ModelLink, VendorLink } from './entity-links'

type PulseSectionProps = {
  movers: RankingMover[]
  droppers: RankingMover[]
}

/**
 * Rank movement panel: gainers and losers calculated from the previous period.
 */
export function PulseSection(props: PulseSectionProps) {
  const { t } = useTranslation()

  return (
    <section className='grid grid-cols-1 gap-3 md:gap-4 lg:grid-cols-2'>
      <PulseCard
        title={t('Trending up')}
        description={t('Models climbing the leaderboard')}
        icon={
          <IconBadge tone='success'>
            <TrendingUp />
          </IconBadge>
        }
      >
        {props.movers.length === 0 ? (
          <PulseEmpty label={t('No notable climbers right now')} />
        ) : (
          <ul aria-label={t('Trending up')} className='flex flex-col gap-2'>
            {props.movers.map((row) => (
              <MoverRow key={row.model_name} row={row} intent='up' />
            ))}
          </ul>
        )}
      </PulseCard>

      <PulseCard
        title={t('Trending down')}
        description={t('Models losing positions')}
        icon={
          <IconBadge tone='destructive'>
            <TrendingDown />
          </IconBadge>
        }
      >
        {props.droppers.length === 0 ? (
          <PulseEmpty label={t('No notable drops right now')} />
        ) : (
          <ul aria-label={t('Trending down')} className='flex flex-col gap-2'>
            {props.droppers.map((row) => (
              <MoverRow key={row.model_name} row={row} intent='down' />
            ))}
          </ul>
        )}
      </PulseCard>
    </section>
  )
}

function PulseCard(props: {
  title: string
  description: string
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card className='rounded-business min-w-0 gap-3 p-2.5 pt-4 md:gap-4 md:p-3 md:pt-5'>
      <header className='flex items-center gap-3 px-1.5 md:px-2'>
        {props.icon}
        <div className='min-w-0'>
          <h3 className='text-base font-semibold'>{props.title}</h3>
          <p className='text-muted-foreground mt-1 text-sm'>
            {props.description}
          </p>
        </div>
      </header>
      {props.children}
    </Card>
  )
}

function PulseEmpty(props: { label: string }) {
  return (
    <div className='text-muted-foreground bg-muted rounded-tile flex min-h-20 items-center justify-center p-4 text-center text-sm'>
      {props.label}
    </div>
  )
}

function MoverRow(props: { row: RankingMover; intent: 'up' | 'down' }) {
  return (
    <li className='bg-muted rounded-tile focus-within:bg-accent hover:bg-secondary flex min-w-0 items-center gap-3 p-3'>
      {props.row.vendor_icon && (
        <span aria-hidden='true' className='shrink-0'>
          {getLobeIcon(props.row.vendor_icon, 20)}
        </span>
      )}
      <div className='min-w-0 flex-1'>
        <ModelLink
          modelName={props.row.model_name}
          className='text-foreground block truncate font-mono text-sm font-medium'
        >
          {props.row.model_name}
        </ModelLink>
        <p className='text-muted-foreground truncate text-xs'>
          #{props.row.current_rank} ·{' '}
          <VendorLink vendor={props.row.vendor}>{props.row.vendor}</VendorLink>
        </p>
      </div>
      <Badge
        variant='ghost'
        className={cn(
          'h-6 font-mono font-semibold tabular-nums',
          props.intent === 'up'
            ? 'bg-tone-green text-success'
            : 'bg-tone-red text-destructive'
        )}
      >
        {props.intent === 'up' ? (
          <ArrowUpRight className='size-3' />
        ) : (
          <ArrowDownRight className='size-3' />
        )}
        <span className='sr-only'>{props.intent === 'up' ? '+' : '−'}</span>
        {Math.abs(props.row.rank_delta)}
      </Badge>
    </li>
  )
}
