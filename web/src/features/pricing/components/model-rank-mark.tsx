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
import { Award, Trophy } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

import type { PodiumRank } from '../types'

const medalInk = {
  1: 'text-medal-gold',
  2: 'text-medal-silver',
  3: 'text-medal-bronze',
} as const

export function ModelRankMark(props: { rank: PodiumRank }) {
  const { t, i18n } = useTranslation()
  const Icon = props.rank === 1 ? Trophy : Award
  return (
    <Badge
      variant='outline'
      className={cn(
        'border-current/35 bg-paper gap-1.5 text-[11px] font-semibold tabular-nums',
        medalInk[props.rank]
      )}
    >
      <Icon aria-hidden='true' />
      {t('7-day rank #{{rank}}', {
        rank: formatNumber(
          props.rank,
          toIntlLocale(i18n.resolvedLanguage || i18n.language)
        ),
      })}
    </Badge>
  )
}
