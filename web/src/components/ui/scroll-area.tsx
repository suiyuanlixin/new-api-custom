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
import { ScrollArea as ScrollAreaPrimitive } from '@base-ui/react/scroll-area'

import { cn } from '@/lib/utils'

// Keep each scroll slot at its natural height. Only the exposed face changes,
// so scrolling does not move the next item or shrink focusable controls.
export function observeCardEdges(viewport: HTMLElement | null) {
  if (!viewport) return
  let frame = 0
  const measure = () => {
    frame = 0
    const bounds = viewport.getBoundingClientRect()
    const rem =
      Number.parseFloat(getComputedStyle(document.documentElement).fontSize) ||
      16
    const cards = Array.from(
      viewport.querySelectorAll<HTMLElement>(
        ':scope.scroll-cards > [data-card-title], :scope > .scroll-cards > [data-card-title], :scope.scroll-results > * > [data-card-title]'
      )
    )
    const sizes = cards.map((card) => {
      const { top, bottom, height } = card.getBoundingClientRect()
      let start = Math.max(0, bounds.top - top)
      let end = Math.max(0, bottom - bounds.bottom)
      // Oversize articles can never fit. Crop between text lines, including
      // mixed Markdown headings, without moving or cloning the linked text.
      if (
        (height > bounds.height || height - start - end > 9 * rem) &&
        start + end > 0 &&
        top < bounds.bottom &&
        bottom > bounds.top
      ) {
        const text = document.createTreeWalker(card, NodeFilter.SHOW_TEXT)
        const range = document.createRange()
        while (text.nextNode()) {
          range.selectNodeContents(text.currentNode)
          for (const line of range.getClientRects()) {
            if (line.top < bounds.top && line.bottom > bounds.top)
              start = Math.max(start, line.bottom - top)
            if (line.bottom > bounds.bottom && line.top < bounds.bottom)
              end = Math.max(end, bottom - line.top)
          }
        }
      }
      return { height, start, end }
    })
    cards.forEach((card, index) => {
      const { height, start, end } = sizes[index]
      const room = height - start - end
      if (room <= 0 || start + end < 1) {
        if (card.hasAttribute('data-edge')) {
          card.removeAttribute('data-edge')
          card.style.removeProperty('--edge-start')
          card.style.removeProperty('--edge-end')
        }
        return
      }
      // A card taller than the viewport must stay readable as it passes
      // through both edges. Its links remain available at either end.
      let mode = 'trim'
      if (height > bounds.height || room > 9 * rem) mode = 'reading'
      else if (room < 1.875 * rem) mode = 'sliver'
      else if (start + end > rem / 2) {
        mode =
          room >= 5.5 * rem && card.querySelector('.announcement-actions')
            ? 'compact'
            : 'preview'
      }
      card.dataset.edge = mode
      card.style.setProperty('--edge-start', `${start}px`)
      card.style.setProperty('--edge-end', `${end}px`)
    })
  }
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  const observer = new ResizeObserver(schedule)
  const contentChanges = new MutationObserver(schedule)
  contentChanges.observe(viewport, { childList: true, subtree: true })
  observer.observe(viewport)
  if (viewport.firstElementChild) observer.observe(viewport.firstElementChild)
  viewport.addEventListener('scroll', schedule, { passive: true })
  measure()
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    contentChanges.disconnect()
    viewport.removeEventListener('scroll', schedule)
  }
}

function ScrollArea({
  className,
  children,
  cardList = false,
  ...props
}: ScrollAreaPrimitive.Root.Props & { cardList?: boolean }) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot='scroll-area'
      className={cn('relative', className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        ref={cardList ? observeCardEdges : undefined}
        data-slot='scroll-area-viewport'
        className={cn(
          'focus-visible:ring-ring/50 size-full max-h-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:outline-1',
          cardList ? 'rounded-tile scroll-py-3' : 'rounded-[inherit]'
        )}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
    </ScrollAreaPrimitive.Root>
  )
}

/** @deprecated ScrollArea handles both axes without rendering tracks. */
function ScrollBar(_props: ScrollAreaPrimitive.Scrollbar.Props): null {
  return null
}

export { ScrollArea, ScrollBar }
