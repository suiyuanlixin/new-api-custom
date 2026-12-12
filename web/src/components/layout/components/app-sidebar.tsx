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
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'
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
import { MOTION_TRANSITION, MOTION_VARIANTS } from '@/lib/motion'

import { checkIsActive } from '../lib/url-utils'
import { NavGroup } from './nav-group'
import { SidebarViewHeader } from './sidebar-view-header'

export function AppSidebar() {
  const { t } = useTranslation()
  const { key, view, navGroups } = useSidebarView()
  const { state, isMobile, openMobile, setOpenMobile } = useSidebar()
  const href = useLocation({ select: (location) => location.href })
  const { open: searchOpen, navigationTriggerRef } = useSearch()
  const shouldReduce = useReducedMotion()
  const compact = state === 'collapsed' && !isMobile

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
      <aside aria-label={t('Console')} className='min-w-0'>
        <MobileSectionNavigation
          title={t('Console')}
          currentTitle={
            activeSubItem?.title ?? activeItem?.title ?? t('Console')
          }
          navigationLabel={t('Toggle sidebar')}
          dialogTitle={t('Sidebar')}
          search={<Search compact />}
          open={openMobile}
          onOpenChange={setOpenMobile}
          triggerRef={navigationTriggerRef}
          finalFocus={searchOpen ? false : navigationTriggerRef}
        >
          <nav aria-label={t('Console')}>
            <WorkspaceSwitcher onSwitch={() => setOpenMobile(false)} />
            {view && <SidebarViewHeader view={view} />}
            {navigation}
          </nav>
        </MobileSectionNavigation>
      </aside>
    )
  }

  return (
    <Sidebar
      collapsible='icon'
      variant='floating'
      position='inline'
      wrapperClassName='sticky top-(--page-top) h-(--console-page-height) self-start'
      className='p-0 group-data-[collapsible=icon]:w-(--sidebar-width-icon)'
    >
      <Card
        data-card-hover='false'
        className='editorial-masthead shrink-0 gap-0 py-3'
      >
        <CardHeader className='gap-3 px-3 group-data-[collapsible=icon]:px-1'>
          <div className='flex items-center justify-between gap-2 px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0'>
            {!compact && (
              <h2 className='text-lg font-semibold'>{t('Console')}</h2>
            )}
            <SidebarTrigger
              ref={navigationTriggerRef}
              aria-label={t('Toggle sidebar')}
            />
          </div>
          <Search compact={compact} />
        </CardHeader>
      </Card>

      <Card data-card-hover='false' className='min-h-0 gap-0 py-2'>
        <WorkspaceSwitcher compact={compact} />
        {view && <SidebarViewHeader view={view} />}
        <SidebarContent
          role='navigation'
          aria-label={t('Console')}
          className='hover-scrollbar gap-0 py-0'
        >
          <AnimatePresence mode='wait' initial={false}>
            <motion.div
              key={key}
              initial={
                shouldReduce ? false : MOTION_VARIANTS.sidebarSlide.initial
              }
              animate={MOTION_VARIANTS.sidebarSlide.animate}
              exit={
                shouldReduce ? undefined : MOTION_VARIANTS.sidebarSlide.exit
              }
              transition={MOTION_TRANSITION.fast}
              className='flex flex-col'
            >
              {navigation}
            </motion.div>
          </AnimatePresence>
        </SidebarContent>
      </Card>
    </Sidebar>
  )
}
