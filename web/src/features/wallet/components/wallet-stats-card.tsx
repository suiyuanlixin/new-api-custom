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
import { Activity, BarChart3, Gauge, WalletCards } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber, formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { UserWalletData } from '../types'

interface WalletStatsCardProps {
  user: Pick<UserWalletData, 'quota' | 'used_quota' | 'request_count'> | null
  myAllowance?: number | null
  balanceDetail?: string
  loading?: boolean
}

export function WalletStatsCard(props: WalletStatsCardProps) {
  const { t, i18n } = useTranslation()
  const teamStats = props.myAllowance !== undefined
  const gridClass = teamStats
    ? 'bg-card rounded-panel shadow-panel grid grid-cols-2 gap-2 p-2.5 sm:grid-cols-4 md:gap-3 md:p-3'
    : 'bg-card rounded-panel shadow-panel grid grid-cols-3 gap-2 p-2.5 sm:grid-cols-[minmax(0,1.2fr)_repeat(2,minmax(0,1fr))] md:gap-3 md:p-3'
  if (props.loading) {
    return (
      <div className={gridClass}>
        {(props.myAllowance === undefined
          ? ['balance', 'usage', 'requests']
          : ['balance', 'allowance', 'usage', 'requests']
        ).map((key) => (
          <div key={key} className='rounded-tile bg-muted min-w-0 p-2.5 sm:p-4'>
            <Skeleton className='h-3.5 w-full' />
            <Skeleton className='mt-2 h-6 w-full sm:h-7' />
            <Skeleton className='mt-1.5 hidden h-3.5 w-24 md:block' />
          </div>
        ))}
      </div>
    )
  }

  const stats: {
    label: string
    value: string
    description: string
    showDescriptionOnMobile?: boolean
    icon: typeof WalletCards
    tone: IconBadgeTone
  }[] = [
    {
      label: t('Current Balance'),
      value: formatQuota(props.user?.quota ?? 0),
      description: props.balanceDetail ?? t('Remaining quota'),
      showDescriptionOnMobile: !!props.balanceDetail,
      icon: WalletCards,
      tone: 'primary',
    },
    {
      label: t('Total Usage'),
      value: formatQuota(props.user?.used_quota ?? 0),
      description: t('Total consumed quota'),
      icon: BarChart3,
      tone: 'neutral',
    },
    {
      label: t('API Requests'),
      value: formatNumber(
        props.user?.request_count ?? 0,
        toIntlLocale(i18n.resolvedLanguage || i18n.language)
      ),
      description: t('Total requests made'),
      icon: Activity,
      tone: 'neutral',
    },
  ]

  if (props.myAllowance !== undefined) {
    stats.splice(1, 0, {
      label: t('My available allowance'),
      value:
        props.myAllowance === null
          ? t('Unlimited')
          : formatQuota(props.myAllowance, t),
      description: t('Shared across your team API keys'),
      icon: Gauge,
      tone: 'info',
    })
  }
  return (
    <div className={gridClass}>
      {stats.map((item) => (
        <div
          key={item.label}
          className={cn(
            'flex min-w-0 flex-col rounded-tile p-2.5 sm:p-4',
            item.tone === 'primary'
              ? 'bg-accent text-accent-foreground'
              : 'bg-muted text-muted-foreground'
          )}
        >
          <div className='flex grow flex-wrap items-center gap-x-1.5 gap-y-1 sm:gap-x-2.5'>
            <IconBadge tone={item.tone} size='stat'>
              <item.icon />
            </IconBadge>
            <div className='min-w-0 text-xs font-medium wrap-anywhere'>
              {item.label}
            </div>
          </div>

          <div
            className={cn(
              'mt-1.5 font-semibold wrap-anywhere tabular-nums sm:mt-2.5',
              item.tone === 'primary'
                ? 'text-base sm:text-3xl'
                : 'text-foreground text-sm sm:text-2xl'
            )}
          >
            {item.value}
          </div>
          <div
            className={cn(
              'mt-1 text-xs wrap-anywhere',
              !item.showDescriptionOnMobile && 'hidden md:block'
            )}
          >
            {item.description}
          </div>
        </div>
      ))}
    </div>
  )
}
