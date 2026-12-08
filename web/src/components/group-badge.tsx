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
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AUTO_GROUP } from '@/lib/constants'
import { cn } from '@/lib/utils'

import { StatusBadge, type StatusBadgeProps } from './status-badge'

type GroupMultiplierTone = 'neutral' | 'warning' | 'info' | 'primary'

// Ink only, no frame: plain-text status carries no border or fill.
const GROUP_MULTIPLIER_TONE_TEXT: Record<GroupMultiplierTone, string> = {
  neutral: 'text-muted-foreground',
  warning: 'text-warning',
  info: 'text-info',
  primary: 'text-primary',
}

export function GroupMultiplierBadge(props: {
  children?: ReactNode
  className?: string
  label?: string
  ratio?: number | null
  tone?: GroupMultiplierTone
}) {
  let tone: GroupMultiplierTone = 'neutral'
  if (props.tone) {
    tone = props.tone
  } else if (props.ratio != null && props.ratio > 1) {
    tone = 'warning'
  } else if (props.ratio != null && props.ratio < 1) {
    tone = 'info'
  }

  return (
    <span
      data-slot='group-ratio'
      className={cn(
        // Stable right column: the probe strip's right edge lines up with the figure.
        'relative inline-flex h-5 min-w-12 shrink-0 items-center justify-end text-sm leading-none font-medium whitespace-nowrap',
        GROUP_MULTIPLIER_TONE_TEXT[tone],
        props.className
      )}
    >
      {/* Text-width anchor: decorative children (Auto dot, flow underline) are
          positioned against this span, so a short "1x" never gets a 48px rule. */}
      <span
        className={cn(
          'relative inline-flex items-center gap-1.5',
          !props.label && 'numeric-value'
        )}
      >
        {props.children}
        {props.label ?? `${props.ratio}x`}
      </span>
    </span>
  )
}

type GroupBadgeProps = Omit<
  StatusBadgeProps,
  'autoColor' | 'label' | 'variant'
> & {
  group?: string | null
  label?: string
  ratio?: number | null
  ratioLabel?: string
  containerClassName?: string
}

function getGroupLabel(params: {
  labelOverride?: string
  groupName?: string
  isAutoGroup: boolean
  isEmptyGroup: boolean
  t: (key: string, options?: { context: string }) => string
}): string {
  if (params.labelOverride) return params.labelOverride
  if (params.isEmptyGroup) return params.t('User Group')
  if (params.isAutoGroup) return params.t('Auto', { context: 'routing' })
  return params.groupName ?? ''
}

export function GroupBadge(props: GroupBadgeProps) {
  const { t } = useTranslation()
  const {
    group,
    label: labelOverride,
    ratio,
    ratioLabel,
    containerClassName,
    copyable = false,
    showDot,
    className,
    ...badgeProps
  } = props
  const groupName = group?.trim()
  const isAutoGroup = groupName === AUTO_GROUP
  const isEmptyGroup = !groupName
  const isSpecialGroup = isAutoGroup || isEmptyGroup
  const label = getGroupLabel({
    labelOverride,
    groupName,
    isAutoGroup,
    isEmptyGroup,
    t,
  })

  const badge = (
    <StatusBadge
      {...badgeProps}
      copyable={copyable}
      label={label}
      showDot={showDot ?? (isSpecialGroup ? false : undefined)}
      variant={isSpecialGroup ? 'neutral' : undefined}
      autoColor={isSpecialGroup ? undefined : groupName}
      className={cn('min-w-0 shrink overflow-hidden', className)}
    />
  )

  if (ratio == null && !ratioLabel) {
    return badge
  }

  return (
    <span
      className={cn(
        'inline-flex max-w-full min-w-0 items-center gap-2 text-sm',
        containerClassName
      )}
    >
      <span className='max-w-full min-w-0 overflow-hidden'>{badge}</span>
      <GroupMultiplierBadge ratio={ratio} label={ratioLabel} />
    </span>
  )
}
