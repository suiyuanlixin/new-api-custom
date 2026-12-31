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
import {
  SectionPageHeader,
  type SectionPageHeaderProps,
} from './section-page-header'

type SlotProps = { children?: ReactNode }

function SectionPageLayoutTitle(_props: SlotProps) {
  return null
}
SectionPageLayoutTitle.displayName = 'SectionPageLayout.Title'

function SectionPageLayoutDescription(_props: SlotProps) {
  return null
}
SectionPageLayoutDescription.displayName = 'SectionPageLayout.Description'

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
  headerVariant?: SectionPageHeaderProps['variant']
  /** Constrain embedded editors only. Lists use document scrolling. */
  fixedContent?: boolean
  stackActionsOnMobile?: boolean
  stickyHeader?: boolean
}

export function SectionPageLayout(props: SectionPageLayoutProps) {
  const pageRef = useRef<HTMLElement>(null)
  const [footerContainer, setFooterContainer] = useState<HTMLDivElement | null>(
    null
  )

  useLayoutEffect(() => {
    const page = pageRef.current
    const workspace = page?.closest<HTMLElement>(
      '[data-slot=console-workspace]'
    )
    if (!props.fixedContent || !page || !workspace) return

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
      const height = `${Math.max(0, Math.floor(viewportBottom - pageTop - bottomPadding))}px`
      if (page.style.height !== height) page.style.height = height
    }
    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(updateHeight)
    }

    updateHeight()
    const observer = new ResizeObserver(scheduleUpdate)
    observer.observe(workspace)
    observer.observe(page)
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
  }, [props.fixedContent])

  let title: ReactNode = null
  let description: ReactNode = null
  let actions: ReactNode = null
  let content: ReactNode = null
  let breadcrumb: ReactNode = null

  Children.forEach(props.children, (node) => {
    if (!isValidElement(node)) return
    const child = node as ReactElement<SlotProps>
    if (child.type === SectionPageLayoutTitle) title = child.props.children
    else if (child.type === SectionPageLayoutDescription) {
      description = child.props.children
    } else if (child.type === SectionPageLayoutActions) {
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
        data-slot='section-page'
        ref={pageRef}
        className={cn('gap-3 md:gap-4', props.fixedContent && 'flex-none')}
      >
        <SectionPageHeader
          sticky={props.stickyHeader && !props.fixedContent}
          variant={props.headerVariant}
          title={title}
          description={description}
          actions={actions}
          breadcrumb={breadcrumb}
          stackActionsOnMobile={props.stackActionsOnMobile}
        />
        <div
          data-slot={props.fixedContent ? 'table-panel' : undefined}
          className={
            props.fixedContent
              ? 'flex min-h-0 min-w-0 flex-1 flex-col gap-3 md:gap-4'
              : 'contents'
          }
        >
          <div
            data-slot='section-content'
            className={cn(
              'min-h-0 min-w-0 px-0',
              props.fixedContent && 'flex-1 overflow-hidden'
            )}
          >
            {content}
          </div>

          <div
            ref={setFooterContainer}
            data-slot='page-footer'
            className={cn(
              'shrink-0 empty:hidden',
              'rounded-panel bg-card shadow-panel px-4 py-3 md:px-5 md:py-4'
            )}
          />
        </div>
      </Main>
    </PageFooterProvider>
  )
}

SectionPageLayout.Title = SectionPageLayoutTitle
SectionPageLayout.Description = SectionPageLayoutDescription
SectionPageLayout.Actions = SectionPageLayoutActions
SectionPageLayout.Content = SectionPageLayoutContent
SectionPageLayout.Breadcrumb = SectionPageLayoutBreadcrumb
