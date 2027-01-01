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
'use client'

import {
  Alert02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  MultiplicationSignCircleIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

import { useTheme } from '@/context/theme-provider'
import { cn } from '@/lib/utils'

import { buttonVariants } from './button'
import { IconBadge } from './icon-badge'
import { Spinner } from './spinner'

const toastIcons = {
  success: (
    <IconBadge tone='info' size='title' className='bg-tone-blue rounded-full'>
      <HugeiconsIcon icon={CheckmarkCircle02Icon} strokeWidth={2} />
    </IconBadge>
  ),
  info: (
    <IconBadge tone='info' size='title' className='bg-tone-blue rounded-full'>
      <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} />
    </IconBadge>
  ),
  warning: (
    <IconBadge
      tone='warning'
      size='title'
      className='bg-tone-orange rounded-full'
    >
      <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
    </IconBadge>
  ),
  error: (
    <IconBadge
      tone='destructive'
      size='title'
      className='bg-tone-red rounded-full'
    >
      <HugeiconsIcon icon={MultiplicationSignCircleIcon} strokeWidth={2} />
    </IconBadge>
  ),
  loading: (
    <IconBadge tone='info' size='title' className='bg-tone-blue rounded-full'>
      <Spinner className='motion-reduce:animate-none' />
    </IconBadge>
  ),
  close: (
    <HugeiconsIcon
      aria-hidden
      icon={Cancel01Icon}
      strokeWidth={2}
      className='size-4'
    />
  ),
}

const toastClasses = {
  toast: cn(
    'bg-foreground text-background rounded-panel flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm shadow-lg',
    'has-[[data-close-button]]:pe-14 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
    // Sonner only hides the content of collapsed cards in its styled mode.
    'data-[expanded=false]:data-[front=false]:*:opacity-0'
  ),
  icon: 'relative grid size-9 shrink-0 place-items-center',
  content: 'min-w-0 flex-[1_1_9rem] wrap-anywhere',
  title: 'leading-5 font-medium whitespace-pre-wrap',
  // Sonner still applies dark-theme description and close button colors in unstyled mode.
  description:
    'mt-0.5 text-[0.8125rem] leading-5 wrap-anywhere text-inherit! opacity-85',
  closeButton: buttonVariants({
    variant: 'ghost',
    size: 'icon-lg',
    className:
      'absolute end-2 top-2 rounded-full bg-background/10! text-inherit! hover:bg-background/20! focus-visible:ring-current',
  }),
  actionButton: buttonVariants({
    variant: 'secondary',
    size: 'sm',
    className:
      'ms-auto h-auto min-h-8 max-w-full rounded-full py-1.5 wrap-anywhere whitespace-normal focus-visible:ring-current',
  }),
  cancelButton: buttonVariants({
    variant: 'ghost',
    size: 'sm',
    className:
      'ms-auto h-auto min-h-8 max-w-full rounded-full py-1.5 wrap-anywhere whitespace-normal focus-visible:ring-current',
  }),
}

export function Toaster(props: ToasterProps) {
  const { t } = useTranslation()
  const { resolvedTheme } = useTheme()

  return (
    <Sonner
      theme={resolvedTheme}
      containerAriaLabel={t('Notifications')}
      offset={{ top: 16 }}
      mobileOffset={{
        top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)',
        left: 12,
        right: 12,
      }}
      {...props}
      className={cn('toaster group', props.className)}
      icons={{ ...toastIcons, ...props.icons }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: t('Close'),
        ...props.toastOptions,
        classNames: { ...toastClasses, ...props.toastOptions?.classNames },
      }}
      style={
        {
          fontFamily: 'var(--font-body)',
          '--width': '24rem',
          ...props.style,
        } as React.CSSProperties
      }
    />
  )
}
