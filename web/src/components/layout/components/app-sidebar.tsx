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
import { ChevronDown } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Search } from '@/components/search'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  Sidebar,
  SidebarContent,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { useSearch } from '@/context/search-provider'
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
    if (searchOpen) setOpenMobile(false)
  }, [searchOpen, setOpenMobile])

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
      <aside aria-label={t('Console')} className='flex min-w-0 flex-col gap-4'>
        <Card data-card-hover='false' className='shrink-0 gap-0 py-3 shadow-sm'>
          <CardHeader className='gap-3 px-3'>
            <h2 className='px-2 text-lg font-semibold'>{t('Console')}</h2>
            <Search />
          </CardHeader>
        </Card>
        <Card data-card-hover='false' className='gap-0 py-2 shadow-sm'>
          <CardContent className='max-h-[calc(100svh-17rem)] overflow-y-auto px-2'>
            <Collapsible open={openMobile} onOpenChange={setOpenMobile}>
              <CollapsibleTrigger
                ref={navigationTriggerRef}
                render={
                  <Button
                    variant='ghost'
                    className='h-auto w-full justify-between gap-3 px-3 py-2 text-left whitespace-normal hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent'
                  />
                }
                aria-label={t('Toggle sidebar')}
              >
                <span className='min-w-0 wrap-anywhere'>
                  {activeSubItem?.title ?? activeItem?.title ?? t('Console')}
                </span>
                <ChevronDown className='size-4 shrink-0' aria-hidden='true' />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <nav aria-label={t('Console')} className='border-t pt-3'>
                  {view && <SidebarViewHeader view={view} />}
                  {navigation}
                </nav>
              </CollapsibleContent>
            </Collapsible>
          </CardContent>
        </Card>
      </aside>
    )
  }

  return (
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
              ref={navigationTriggerRef}
              aria-label={t('Toggle sidebar')}
            />
          </div>
          <Search compact={compact} />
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
              {navigation}
            </motion.div>
          </AnimatePresence>
        </SidebarContent>
      </Card>
    </Sidebar>
  )
}
