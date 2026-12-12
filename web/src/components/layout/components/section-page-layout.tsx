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
  Children,
  isValidElement,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'

import { cn } from '@/lib/utils'

import { Main } from './main'
import { PageFooterProvider } from './page-footer'

type SlotProps = { children?: ReactNode }

function SectionPageLayoutTitle(_props: SlotProps) {
  return null
}
SectionPageLayoutTitle.displayName = 'SectionPageLayout.Title'

function SectionPageLayoutActions(_props: SlotProps) {
  return null
}
SectionPageLayoutActions.displayName = 'SectionPageLayout.Actions'

function SectionPageLayoutContent(_props: SlotProps) {
  return null
}
SectionPageLayoutContent.displayName = 'SectionPageLayout.Content'

function SectionPageLayoutBreadcrumb(_props: SlotProps) {
  return null
}
SectionPageLayoutBreadcrumb.displayName = 'SectionPageLayout.Breadcrumb'

export type SectionPageLayoutProps = {
  children: ReactNode
  /** Fit table pages to the remaining viewport while keeping the title in flow. */
  fixedContent?: boolean
  stackActionsOnMobile?: boolean
}

export function SectionPageLayout(props: SectionPageLayoutProps) {
  const pageRef = useRef<HTMLDivElement>(null)
  const mastheadRef = useRef<HTMLDivElement>(null)
  const [footerContainer, setFooterContainer] = useState<HTMLDivElement | null>(
    null
  )

  useLayoutEffect(() => {
    const page = pageRef.current
    const workspace = page?.closest<HTMLElement>(
      '[data-slot=console-workspace]'
    )
    const masthead = mastheadRef.current
    if (!props.fixedContent || !page || !workspace || !masthead) return

    let frame = 0
    const updateHeight = () => {
      frame = 0
      const viewport = window.visualViewport
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportBottom =
        viewportTop + (viewport?.height ?? window.innerHeight)
      const pageTop = Math.max(viewportTop, page.getBoundingClientRect().top)
      const bottomPadding =
        Number.parseFloat(getComputedStyle(workspace).paddingBottom) || 0
      const mastheadMargin =
        Number.parseFloat(getComputedStyle(masthead).marginBottom) || 0
      // If the keyboard or wrapped controls leave too little height, scroll
      // the page rather than collapsing the table and hiding its controls.
      const minimum =
        masthead.offsetHeight +
        mastheadMargin +
        (footerContainer?.offsetHeight ?? 0) +
        144
      const height = `${Math.max(minimum, Math.floor(viewportBottom - pageTop - bottomPadding))}px`
      if (page.style.height !== height) page.style.height = height
    }
    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(updateHeight)
    }

    updateHeight()
    const observer = new ResizeObserver(scheduleUpdate)
    observer.observe(workspace)
    observer.observe(page)
    observer.observe(masthead)
    if (footerContainer) observer.observe(footerContainer)
    window.addEventListener('resize', scheduleUpdate)
    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.visualViewport?.addEventListener('resize', scheduleUpdate)
    window.visualViewport?.addEventListener('scroll', scheduleUpdate, {
      passive: true,
    })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', scheduleUpdate)
      window.removeEventListener('scroll', scheduleUpdate)
      window.visualViewport?.removeEventListener('resize', scheduleUpdate)
      window.visualViewport?.removeEventListener('scroll', scheduleUpdate)
      if (frame) cancelAnimationFrame(frame)
      page.style.removeProperty('height')
    }
  }, [props.fixedContent, footerContainer])

  let title: ReactNode = null
  let actions: ReactNode = null
  let content: ReactNode = null
  let breadcrumb: ReactNode = null

  Children.forEach(props.children, (node) => {
    if (!isValidElement(node)) return
    const child = node as ReactElement<SlotProps>
    if (child.type === SectionPageLayoutTitle) title = child.props.children
    else if (child.type === SectionPageLayoutActions) {
      actions = child.props.children
    } else if (child.type === SectionPageLayoutContent) {
      content = child.props.children
    } else if (child.type === SectionPageLayoutBreadcrumb) {
      breadcrumb = child.props.children
    }
  })

  return (
    <PageFooterProvider container={footerContainer}>
      <Main
        ref={pageRef}
        className={props.fixedContent ? 'flex-none' : undefined}
      >
        <div
          ref={mastheadRef}
          data-slot='page-masthead'
          className='editorial-masthead border-b-rule mb-5 flex shrink-0 flex-col gap-2 border-b px-0 pt-4 pb-3 sm:pb-4'
        >
          {breadcrumb != null && <div>{breadcrumb}</div>}
          <div className='flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3'>
            <div
              className={cn(
                'min-w-0 grow basis-44',
                props.stackActionsOnMobile && 'max-sm:basis-full'
              )}
            >
              <h1 className='page-title'>{title}</h1>
            </div>
            {actions != null && (
              <div
                data-slot='page-actions'
                className='flex max-w-full min-w-0 flex-wrap items-center gap-2 sm:ms-auto [&_[data-slot=button]]:max-w-full [&_[data-slot=button]]:whitespace-normal'
              >
                {actions}
              </div>
            )}
          </div>
        </div>

        <div
          className={cn(
            'min-h-0 min-w-0 flex-1 px-0 pb-3 sm:pb-4',
            props.fixedContent && 'overflow-hidden'
          )}
        >
          {content}
        </div>

        <div
          ref={setFooterContainer}
          className='shrink-0 border-t px-0 py-2.5 empty:hidden sm:py-3'
        />
      </Main>
    </PageFooterProvider>
  )
}

SectionPageLayout.Title = SectionPageLayoutTitle
SectionPageLayout.Actions = SectionPageLayoutActions
SectionPageLayout.Content = SectionPageLayoutContent
SectionPageLayout.Breadcrumb = SectionPageLayoutBreadcrumb
