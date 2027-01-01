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
import { Link } from '@tanstack/react-router'
import { Bell, BellRing, X } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import {
  NotificationFeed,
  type NotificationFeedProps,
} from '@/components/notification-feed'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { IconBadge } from '@/components/ui/icon-badge'
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover'
import { useMediaQuery } from '@/hooks/use-media-query'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

type NotificationPopoverProps = NotificationFeedProps & {
  open: boolean
  onOpenChange: (open: boolean) => void
  unreadCount: number
  className?: string
}

export function NotificationPopover(props: NotificationPopoverProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const compact = useMediaQuery('(max-width: 767px), (max-height: 400px)')
  const { open, onOpenChange } = props
  useEffect(() => {
    if (compact && open) onOpenChange(false)
  }, [compact, open, onOpenChange])

  const bell = (
    <>
      <Bell aria-hidden className='size-4.5' />
      {props.unreadCount > 0 && (
        <Badge
          variant='destructive'
          className='absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] leading-none font-semibold tabular-nums'
        >
          {props.unreadCount > 99
            ? '99+'
            : formatNumber(props.unreadCount, locale)}
        </Badge>
      )}
    </>
  )
  const trigger = {
    variant: 'ghost',
    size: 'icon-lg',
    className: cn(
      'relative rounded-full data-popup-open:bg-tone-blue data-popup-open:text-primary',
      props.className
    ),
    'aria-label': t('Notifications'),
  } as const

  if (compact) {
    return (
      <Button
        {...trigger}
        role='link'
        render={<Link to='/notifications' search={{ tab: props.activeTab }} />}
      >
        {bell}
      </Button>
    )
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger render={<Button {...trigger} />}>{bell}</PopoverTrigger>
      <PopoverContent
        align='end'
        sideOffset={16}
        collisionPadding={12}
        className='rounded-panel no-scrollbar max-h-[min(38rem,var(--available-height))] w-[min(28rem,calc(100vw-1.5rem))] gap-4 overflow-hidden p-4 shadow-xl'
      >
        <PopoverHeader className='shrink-0 flex-row items-center gap-3'>
          <IconBadge
            tone='primary'
            size='lg'
            className='bg-tone-blue rounded-full'
          >
            <BellRing />
          </IconBadge>
          <PopoverTitle className='min-w-0 flex-1 text-xl leading-tight font-semibold tracking-tight wrap-anywhere'>
            {t('Notification center')}
          </PopoverTitle>
          <Button
            type='button'
            variant='ghost'
            size='icon-lg'
            className='bg-muted text-muted-foreground rounded-full'
            aria-label={t('Close')}
            onClick={() => onOpenChange(false)}
          >
            <X aria-hidden />
          </Button>
        </PopoverHeader>
        <NotificationFeed {...props} />
      </PopoverContent>
    </Popover>
  )
}
