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
import { List, Menu } from 'lucide-react'
import type { ComponentProps, ReactNode, Ref } from 'react'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { useMediaQuery } from '@/hooks/use-media-query'

type MobileSectionNavigationProps = {
  title: string
  currentTitle: string
  navigationLabel: string
  dialogTitle: string
  search?: ReactNode
  inline?: boolean
  footer?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  triggerRef?: Ref<HTMLButtonElement>
  finalFocus?: ComponentProps<typeof Dialog>['finalFocus']
  children: ReactNode
}

/** Compact section controls shared by the mobile console and documentation. */
export function MobileSectionNavigation({
  triggerRef,
  ...props
}: MobileSectionNavigationProps) {
  const inline = props.inline
  const Icon = inline ? Menu : List
  const shortViewport = useMediaQuery('(max-height: 500px)')
  const dialog = (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title={props.dialogTitle}
      description={props.currentTitle}
      finalFocus={props.finalFocus}
      footer={shortViewport ? undefined : props.footer}
      footerClassName='mx-0 mb-0 max-h-[32dvh] overflow-y-auto p-0 sm:mx-0 sm:mb-0 sm:p-0'
      trigger={
        <Button
          ref={triggerRef}
          variant='ghost'
          size='icon-lg'
          className={inline ? 'rounded-full max-md:size-11' : 'rounded-xl'}
          aria-label={props.navigationLabel}
          title={props.navigationLabel}
        >
          <Icon className='size-4.5' aria-hidden='true' />
        </Button>
      }
      contentClassName='max-h-[min(80svh,var(--dialog-available-height,calc(100dvh-2rem)))] px-3 pb-2 sm:max-w-sm sm:px-3 sm:pb-2'
      headerClassName='pr-8 pl-1'
    >
      {props.children}
      {shortViewport && props.footer && (
        <div className='mt-4'>{props.footer}</div>
      )}
    </Dialog>
  )
  if (inline) return dialog

  return (
    <Card data-card-hover='false' className='shrink-0 gap-0 rounded-2xl py-2'>
      <CardHeader className='flex flex-row items-center justify-between gap-2 px-2'>
        <h2 className='min-w-0 truncate px-3 text-base font-semibold'>
          {props.title}
        </h2>
        <div className='flex shrink-0 items-center gap-1'>
          {props.search}
          {dialog}
        </div>
      </CardHeader>
    </Card>
  )
}
