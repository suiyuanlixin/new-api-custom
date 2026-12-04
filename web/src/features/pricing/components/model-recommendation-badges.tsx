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
  Medal01Icon,
  PinIcon,
  StarAward02Icon,
  TrophyIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const badgeClass =
  'border-current/35 bg-paper gap-1.5 text-[11px] font-semibold'
const usageMedals = [
  { icon: TrophyIcon, ink: 'text-medal-gold', labelKey: 'Gold medal' },
  { icon: Medal01Icon, ink: 'text-medal-silver', labelKey: 'Silver medal' },
  { icon: StarAward02Icon, ink: 'text-medal-bronze', labelKey: 'Bronze medal' },
] as const

export function ModelRecommendationBadges(props: {
  usageRank?: number
  pinned?: boolean
}) {
  const { t } = useTranslation()
  const medal = props.usageRank ? usageMedals[props.usageRank - 1] : undefined
  if (!medal && !props.pinned) return null
  return (
    <div className='flex min-w-0 flex-wrap items-center gap-1.5'>
      {medal && (
        <Badge variant='outline' className={cn(badgeClass, medal.ink)}>
          <HugeiconsIcon
            icon={medal.icon}
            strokeWidth={2}
            role='img'
            aria-label={t(medal.labelKey)}
          />
          {t('Most used')}
        </Badge>
      )}
      {props.pinned && (
        <Badge variant='outline' className={cn(badgeClass, 'text-foreground')}>
          <HugeiconsIcon icon={PinIcon} strokeWidth={2} aria-hidden='true' />
          {t('Pinned recommendation')}
        </Badge>
      )}
    </div>
  )
}
