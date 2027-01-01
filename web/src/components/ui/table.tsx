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

import * as React from 'react'

import { cn } from '@/lib/utils'

function Table({
  className,
  ref,
  withContainer = true,
  pageHeader = false,
  fixedHeader = false,
  containerClassName,
  ...props
}: React.ComponentProps<'table'> & {
  withContainer?: boolean
  pageHeader?: boolean
  /** Fixed-height tables use native sticky headers inside their own scroller. */
  fixedHeader?: boolean
  containerClassName?: string
}) {
  const tableRef = React.useRef<HTMLTableElement>(null)
  React.useImperativeHandle<HTMLTableElement | null, HTMLTableElement | null>(
    ref,
    () => tableRef.current,
    [withContainer]
  )
  // overflow-x creates a scroll container, so native sticky cannot follow the
  // document. Move the real thead only on Y; sizing, pinning and focus stay native.
  React.useLayoutEffect(() => {
    const table = tableRef.current
    // With no built-in container, the caller supplies the scroll surface.
    const viewport = table?.parentElement
    if (!table || !viewport) return
    const head = table.tHead

    let offset = 0
    let frame = 0
    const update = () => {
      frame = 0
      if (!head) return
      const rect = head.getBoundingClientRect()
      const top = rect.top - offset
      const inset =
        Number.parseFloat(getComputedStyle(table).scrollMarginTop) || 0
      const bottom = table.getBoundingClientRect().bottom - rect.height
      const next = Math.max(0, Math.min(inset, bottom) - top)
      if (offset === next) return
      offset = next
      head.style.translate = next ? `0 ${next}px` : ''
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    // Round the visible segment of each row, including under pinned actions.
    const updateCrop = () => {
      const width = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
      const rtl = getComputedStyle(viewport).direction === 'rtl'
      const start = rtl ? width + viewport.scrollLeft : viewport.scrollLeft
      const left = Math.max(0, Math.min(width, start))
      table.style.setProperty('--table-crop-left', `${left}px`)
      table.style.setProperty('--table-crop-right', `${width - left}px`)
    }

    const updateHeaderInset = () => {
      if (fixedHeader && head) {
        table.style.setProperty(
          '--scroll-inset',
          `calc(${head.getBoundingClientRect().height}px + 0.25rem) 0px`
        )
      }
    }
    updateCrop()
    updateHeaderInset()
    const observer = new ResizeObserver(() => {
      updateCrop()
      updateHeaderInset()
      if (pageHeader) schedule()
    })
    observer.observe(viewport)
    observer.observe(table)
    if (fixedHeader && head) observer.observe(head)
    viewport.addEventListener('scroll', updateCrop, { passive: true })
    if (pageHeader && head) {
      update()
      observer.observe(head)
      observer.observe(document.body)
      window.addEventListener('scroll', schedule, { passive: true })
      window.addEventListener('resize', schedule)
    }
    return () => {
      observer.disconnect()
      viewport.removeEventListener('scroll', updateCrop)
      table.style.removeProperty('--scroll-inset')
      table.style.removeProperty('--table-crop-left')
      table.style.removeProperty('--table-crop-right')
      if (pageHeader && head) {
        window.removeEventListener('scroll', schedule)
        window.removeEventListener('resize', schedule)
        cancelAnimationFrame(frame)
        head.style.removeProperty('translate')
      }
    }
  }, [pageHeader, fixedHeader, withContainer])

  const table = (
    <table
      ref={tableRef}
      data-slot='table'
      data-page-table={pageHeader || undefined}
      data-scroll-table={fixedHeader || undefined}
      className={cn(
        'w-full caption-bottom text-sm tabular-nums [font-family:var(--font-body)] [&_td]:text-sm [&_td]:font-medium [&_th]:text-sm [&_:is(th,td)_*]:[font-family:inherit] [&_:is(th,td)_*]:[font-size:inherit] [&_:is(th,td)_*]:[font-weight:inherit]',
        '[&_[data-table-text=secondary]]:text-xs [&_[data-table-text=secondary]]:font-normal',
        className
      )}
      {...props}
    />
  )

  if (!withContainer) return table

  return (
    <div
      data-slot='table-container'
      className={cn(
        'relative w-full',
        fixedHeader ? 'overflow-auto' : 'overflow-x-auto overflow-y-hidden',
        containerClassName
      )}
    >
      {table}
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
  return (
    <thead
      data-slot='table-header'
      className={cn('bg-transparent', className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<'tbody'>) {
  return (
    <tbody
      data-slot='table-body'
      className={cn('bg-(--table-row) [&>tr]:h-15', className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<'tfoot'>) {
  return (
    <tfoot
      data-slot='table-footer'
      className={cn('bg-transparent font-medium', className)}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<'tr'>) {
  return (
    <tr
      data-slot='table-row'
      className={cn(
        'group bg-inherit data-[state=selected]:bg-accent transition-colors hover:bg-secondary has-aria-expanded:bg-secondary',
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th
      data-slot='table-head'
      className={cn(
        'text-foreground h-10 px-2 text-left align-middle font-medium whitespace-nowrap [&:has([role=checkbox])]:pr-0',
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<'td'>) {
  return (
    <td
      data-slot='table-cell'
      className={cn(
        'p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0',
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<'caption'>) {
  return (
    <caption
      data-slot='table-caption'
      className={cn('text-muted-foreground mt-4 text-sm', className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
