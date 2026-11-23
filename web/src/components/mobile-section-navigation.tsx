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
import { List } from 'lucide-react'
import type { ComponentProps, ReactNode, Ref } from 'react'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'

type MobileSectionNavigationProps = {
  title: string
  currentTitle: string
  navigationLabel: string
  dialogTitle: string
  search: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  triggerRef?: Ref<HTMLButtonElement>
  finalFocus?: ComponentProps<typeof Dialog>['finalFocus']
  children: ReactNode
}

/** Compact section controls shared by the mobile console and documentation. */
export function MobileSectionNavigation(props: MobileSectionNavigationProps) {
  return (
    <Card
      data-card-hover='false'
      className='editorial-masthead shrink-0 gap-0 py-2'
    >
      <CardHeader className='flex flex-row items-center justify-between gap-2 px-3'>
        <h2 className='min-w-0 truncate px-2 text-base font-semibold'>
          {props.title}
        </h2>
        <div className='flex shrink-0 items-center gap-1'>
          {props.search}
          <Dialog
            open={props.open}
            onOpenChange={props.onOpenChange}
            title={props.dialogTitle}
            description={props.currentTitle}
            finalFocus={props.finalFocus}
            trigger={
              <Button
                ref={props.triggerRef}
                variant='ghost'
                size='icon-lg'
                aria-label={props.navigationLabel}
                title={props.navigationLabel}
              >
                <List className='size-4' aria-hidden='true' />
              </Button>
            }
            contentClassName='max-h-[min(80svh,var(--dialog-available-height,calc(100dvh-2rem)))] sm:max-w-sm'
            headerClassName='pr-8'
            bodyClassName='px-0'
          >
            {props.children}
          </Dialog>
        </div>
      </CardHeader>
    </Card>
  )
}
