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
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Search } from '@/components/search'
import { Card, CardHeader } from '@/components/ui/card'
import {
  Sidebar,
  SidebarContent,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { useSearch } from '@/context/search-provider'
import { useSidebarView } from '@/hooks/use-sidebar-view'
import { MOTION_TRANSITION, MOTION_VARIANTS } from '@/lib/motion'

import { NavGroup } from './nav-group'
import { SidebarViewHeader } from './sidebar-view-header'

export function AppSidebar() {
  const { t } = useTranslation()
  const { key, view, navGroups } = useSidebarView()
  const { state, isMobile, setOpenMobile } = useSidebar()
  const { open: searchOpen, navigationTriggerRef } = useSearch()
  const shouldReduce = useReducedMotion()
  const compact = state === 'collapsed' && !isMobile

  // The search dialog becomes the active mobile overlay for either its trigger
  // or the keyboard shortcut. Do not leave a second focus trap underneath it.
  useEffect(() => {
    if (searchOpen) setOpenMobile(false)
  }, [searchOpen, setOpenMobile])

  return (
    <>
      {isMobile && (
        <Card
          data-card-hover='false'
          className='shrink-0 gap-0 py-3 shadow-sm md:hidden'
        >
          <CardHeader className='gap-3 px-3'>
            <div className='flex items-center justify-between gap-2 px-2'>
              <h2 className='text-lg font-semibold'>{t('Console')}</h2>
              <SidebarTrigger
                ref={navigationTriggerRef}
                aria-label={t('Toggle sidebar')}
              />
            </div>
            <Search />
          </CardHeader>
        </Card>
      )}
      <Sidebar
        collapsible='icon'
        variant='floating'
        position='inline'
        wrapperClassName='sticky top-24 h-(--console-page-height) self-start'
        className='p-0 group-data-[collapsible=icon]:w-(--sidebar-width-icon) [&>[data-slot=sidebar-inner]]:gap-4 [&>[data-slot=sidebar-inner]]:bg-transparent [&>[data-slot=sidebar-inner]]:shadow-none [&>[data-slot=sidebar-inner]]:ring-0'
      >
        <Card data-card-hover='false' className='shrink-0 gap-0 py-3 shadow-sm'>
          <CardHeader className='gap-3 px-3 group-data-[collapsible=icon]:px-1'>
            <div className='flex items-center justify-between gap-2 px-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0'>
              {!compact && (
                <h2 className='text-lg font-semibold'>{t('Console')}</h2>
              )}
              <SidebarTrigger
                ref={isMobile ? undefined : navigationTriggerRef}
                aria-label={t('Toggle sidebar')}
              />
            </div>
            <Search compact={compact} ref={isMobile ? null : undefined} />
          </CardHeader>
        </Card>

        <Card data-card-hover='false' className='min-h-0 gap-0 py-2 shadow-sm'>
          {view && <SidebarViewHeader view={view} />}
          <SidebarContent className='hover-scrollbar gap-0 py-0'>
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
                {navGroups.map((group) => (
                  <NavGroup key={group.id || group.title} {...group} />
                ))}
              </motion.div>
            </AnimatePresence>
          </SidebarContent>
        </Card>
      </Sidebar>
    </>
  )
}
