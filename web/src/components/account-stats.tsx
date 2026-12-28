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
import { Activity, BarChart3, WalletCards } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { IconBadge } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

interface AccountStatsProps {
  user: { quota: number; used_quota: number } | null
  requests?: string
  loading?: boolean
}

export function AccountStats(props: AccountStatsProps) {
  const { t } = useTranslation()
  const stats = [
    {
      label: t('Current Balance'),
      value: formatQuota(props.user?.quota ?? 0),
      description: t('Remaining quota'),
      icon: WalletCards,
      tone: 'success',
      tile: 'bg-tone-green',
    },
    {
      label: t('Total Usage'),
      value: formatQuota(props.user?.used_quota ?? 0),
      description: t('Total consumed quota'),
      icon: BarChart3,
      tone: 'info',
      tile: 'bg-tone-blue',
    },
    {
      label: t('API Requests'),
      value: props.requests,
      description: t('Total requests made'),
      icon: Activity,
      tone: 'chart-4',
      tile: 'bg-tone-orange',
    },
  ] as const

  return (
    <div
      className='grid grid-cols-3 gap-2 p-2.5 md:gap-3 md:p-3'
      aria-busy={props.loading}
    >
      {stats.map((item) => (
        <div
          key={item.tone}
          className={cn('rounded-tile min-w-0 px-2 py-3 sm:p-4', item.tile)}
        >
          {props.loading ? (
            <>
              <Skeleton className='bg-secondary h-5 w-24 max-w-full sm:h-7' />
              <Skeleton className='bg-secondary mt-1.5 h-6 w-28 max-w-full sm:mt-2 sm:h-8' />
              <Skeleton className='bg-secondary mt-1 hidden h-4 w-24 max-w-full md:block' />
            </>
          ) : (
            <>
              <div className='flex min-w-0 items-center gap-1 sm:gap-2'>
                <IconBadge
                  tone={item.tone}
                  size='stat'
                  className='@max-sm/content:hidden'
                >
                  <item.icon />
                </IconBadge>
                <div
                  className='text-muted-foreground min-w-0 truncate text-[11px] font-medium sm:text-xs'
                  title={item.label}
                >
                  {item.label}
                </div>
              </div>
              <div className='text-foreground mt-1.5 font-mono text-sm font-bold tracking-tight wrap-anywhere tabular-nums sm:mt-2 sm:text-xl @2xl/content:text-2xl'>
                {item.value}
              </div>
              <div className='text-muted-foreground mt-1 hidden text-xs md:block'>
                {item.description}
              </div>
            </>
          )}
        </div>
      ))}
    </div>
  )
}
