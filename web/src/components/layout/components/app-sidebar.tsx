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
import { useLocation } from '@tanstack/react-router'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import { MobileSectionNavigation } from '@/components/mobile-section-navigation'
import { Search } from '@/components/search'
import { Card, CardHeader } from '@/components/ui/card'
import {
  Sidebar,
  SidebarContent,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { useSearch } from '@/context/search-provider'
import { WorkspaceSwitcher } from '@/features/teams/workspaces'
import { useSidebarView } from '@/hooks/use-sidebar-view'

import { checkIsActive } from '../lib/url-utils'
import { NavGroup } from './nav-group'
import { SidebarViewHeader } from './sidebar-view-header'

// The desktop rail and mobile dialog each own their scroll position.
// A ref callback sets up the observer when the mobile portal actually mounts.
function observeSidebarMenu(menu: HTMLElement | null) {
  const viewport = menu?.closest<HTMLElement>(
    '[data-sidebar="content"],[data-slot="dialog-scroll"]'
  )
  if (!menu || !viewport) return

  const reveal = (target: Element | null) => {
    if (!target) return
    const bounds = viewport.getBoundingClientRect()
    const item = target.getBoundingClientRect()
    let bottom = item.bottom
    if (target.matches('[aria-expanded="true"]')) {
      const panel = target.nextElementSibling
      const child = panel?.querySelector('[data-sidebar="menu-sub-button"]')
      if (panel && child) {
        // Follow the panel as it opens, keeping the trigger and first option together.
        bottom = Math.min(
          child.getBoundingClientRect().bottom,
          panel.getBoundingClientRect().bottom,
          item.top + bounds.height - 8
        )
      }
    }
    if (item.top < bounds.top) {
      viewport.scrollTop += item.top - bounds.top - 8
    } else if (bottom > bounds.bottom) {
      viewport.scrollTop += bottom - bounds.bottom + 8
    }
  }

  reveal(menu.querySelector('[data-active]'))
  const observer = new ResizeObserver(() => {
    // Expanding a different group must not send the user back to the
    // current route while they are exploring the rest of the menu.
    const focused = document.activeElement
    reveal(
      menu.contains(focused) ? focused : menu.querySelector('[data-active]')
    )
  })
  observer.observe(viewport)
  // A group can finish unfolding after the scroll viewport stops resizing.
  observer.observe(menu)
  return () => observer.disconnect()
}

export function AppSidebar(props: { siteNavigation?: ReactNode }) {
  const { t } = useTranslation()
  const { key, view, navGroups } = useSidebarView()
  const { state, isMobile, openMobile, setOpenMobile } = useSidebar()
  const href = useLocation({ select: (location) => location.href })
  const { open: searchOpen, navigationTriggerRef } = useSearch()
  const compact = state === 'collapsed' && !isMobile

  const contentRef = useRef<HTMLDivElement>(null)
  const navigationId = useId()
  const focusedControl = useRef<HTMLElement | null>(null)

  useLayoutEffect(() => {
    // Compact search and submenu triggers replace the expanded controls.
    // Restore focus only if that replacement left it on the document.
    const control = focusedControl.current
    if (
      !isMobile &&
      control &&
      !control.isConnected &&
      document.activeElement === document.body
    ) {
      navigationTriggerRef.current?.focus({ preventScroll: true })
    }
    focusedControl.current = null
  }, [compact, isMobile, navigationTriggerRef])

  useLayoutEffect(() => {
    if (!isMobile) return observeSidebarMenu(contentRef.current)
  }, [compact, href, isMobile, key])

  // Keep the navigation compact when opening search from its trigger or shortcut.
  useEffect(() => {
    if (searchOpen || !isMobile) setOpenMobile(false)
  }, [searchOpen, isMobile, setOpenMobile])

  const navigation = (
    <>
      {navGroups.map((group) => (
        <NavGroup key={group.id || group.title} {...group} />
      ))}
    </>
  )

  if (isMobile) {
    const activeItem = navGroups
      .flatMap((group) => group.items)
      .find((item) => checkIsActive(href, item))
    const activeSubItem = activeItem?.items?.find((item) =>
      checkIsActive(href, item)
    )

    return (
      <MobileSectionNavigation
        title={t('Console')}
        currentTitle={activeSubItem?.title ?? activeItem?.title ?? t('Console')}
        navigationLabel={t('Toggle sidebar')}
        dialogTitle={t('Sidebar')}
        inline
        footer={props.siteNavigation}
        open={openMobile}
        onOpenChange={setOpenMobile}
        triggerRef={navigationTriggerRef}
        finalFocus={searchOpen ? false : navigationTriggerRef}
      >
        <nav
          ref={observeSidebarMenu}
          aria-label={t('Console')}
          className='flex flex-col gap-5'
        >
          <WorkspaceSwitcher onSwitch={() => setOpenMobile(false)} />
          {view && <SidebarViewHeader view={view} />}
          {navigation}
        </nav>
      </MobileSectionNavigation>
    )
  }

  return (
    <Sidebar
      collapsible='icon'
      variant='floating'
      position='inline'
      onFocusCapture={(event) => {
        focusedControl.current = event.target
      }}
      onBlurCapture={(event) => {
        if (event.relatedTarget) focusedControl.current = null
      }}
      wrapperClassName='console-sidebar sticky top-24 h-(--console-page-height) self-start'
      className='p-0 group-data-[collapsible=icon]:w-(--sidebar-width-icon) [&>[data-slot=sidebar-inner]]:bg-transparent [&>[data-slot=sidebar-inner]]:shadow-none [&>[data-slot=sidebar-inner]]:ring-0'
    >
      <Card
        data-card-hover='false'
        className='group-data-[collapsible=icon]:rounded-shell min-h-0 gap-0 py-3 group-data-[collapsible=icon]:py-2.5'
      >
        <CardHeader className='shrink-0 grid-cols-[minmax(0,1fr)] gap-2 px-3 pb-3 group-data-[collapsible=icon]:px-2.5'>
          <div className='flex min-w-0 items-center justify-end'>
            {!compact && (
              <h2 className='me-auto min-w-0 truncate ps-2 text-base font-semibold'>
                {t('Console')}
              </h2>
            )}
            <SidebarTrigger
              className={
                compact
                  ? 'rounded-tile size-11 [&_svg]:size-5'
                  : 'rounded-tile size-10 [&_svg]:size-4.5'
              }
              ref={navigationTriggerRef}
              aria-label={t('Toggle sidebar')}
              aria-controls={navigationId}
              aria-expanded={!compact}
            />
          </div>
          <Search
            compact={compact}
            className={
              compact ? 'rounded-tile size-11 [&_svg]:size-5' : undefined
            }
          />
        </CardHeader>
        {view && <SidebarViewHeader view={view} />}
        <SidebarContent
          id={navigationId}
          role='navigation'
          aria-label={t('Console')}
          className='gap-0 py-0'
        >
          <div
            key={key}
            ref={contentRef}
            className='console-nav flex flex-col gap-4 group-data-[collapsible=icon]:gap-3'
          >
            <WorkspaceSwitcher compact={compact} />
            {navigation}
          </div>
        </SidebarContent>
      </Card>
    </Sidebar>
  )
}
