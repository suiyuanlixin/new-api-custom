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
import { useRouterState } from '@tanstack/react-router'
import { useState } from 'react'

import { CommandMenu } from '@/components/command-menu'
import { AnimatedOutlet } from '@/components/page-transition'
import { SkipToMain } from '@/components/skip-to-main'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { useMediaQuery } from '@/hooks/use-media-query'
import { getCookie } from '@/lib/cookies'
import { useAuthStore } from '@/stores/auth-store'

import { normalizeHref } from '../lib/url-utils'
import { AppHeader } from './app-header'
import { AppSidebar } from './app-sidebar'
import { PublicLayout } from './public-layout'

type AuthenticatedLayoutProps = {
  children?: React.ReactNode
}

export function AuthenticatedLayout(props: AuthenticatedLayoutProps) {
  const narrow = useMediaQuery('(max-width: 1023px)')
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = getCookie('sidebar_state')
    return saved === undefined ? undefined : saved !== 'false'
  })
  const signedIn = useAuthStore((s) => !!s.auth.user)
  const isChannelStatus = useRouterState({
    select: (state) =>
      normalizeHref(state.matches.at(-1)?.pathname ?? '') === '/channel-status',
  })
  // Unmount pages on sign-out, otherwise their queries refetch and toast "Session expired!" / "invalid access token"
  if (!signedIn) return null

  // Channel status uses the top navigation but keeps the console session guard.
  if (isChannelStatus) {
    return (
      <>
        <SkipToMain />
        <PublicLayout showMainContainer={false}>
          <div
            id='content'
            tabIndex={-1}
            className='@container/content mx-auto w-full max-w-7xl px-4 pt-20 pb-8 outline-none sm:pb-10 md:px-6 md:pt-24 xl:px-8'
          >
            {props.children ?? <AnimatedOutlet />}
          </div>
        </PublicLayout>
      </>
    )
  }

  return (
    <LayoutProvider>
      <SearchProvider>
        <SidebarProvider
          open={sidebarOpen ?? !narrow}
          onOpenChange={setSidebarOpen}
          className='bg-background min-h-svh flex-col [--console-page-height:calc(100svh-9.75rem)] sm:[--console-page-height:calc(100svh-10.25rem)] md:[--console-page-height:calc(100svh-7.25rem)]'
          style={{ '--sidebar-width': '16.5rem' } as React.CSSProperties}
        >
          <SkipToMain />
          <AppHeader />
          <div
            data-slot='console-workspace'
            className='mx-auto flex min-h-0 w-full max-w-[1800px] flex-1 flex-col justify-center gap-3 px-4 pt-20 pb-3 sm:pb-5 md:flex-row md:items-start md:gap-4 md:px-6 md:pt-24 xl:px-8'
          >
            <AppSidebar />
            <SidebarInset
              id='content'
              tabIndex={-1}
              className='@container/content mx-0 min-h-(--console-page-height) max-w-none min-w-0 bg-transparent outline-none'
            >
              {props.children ?? <AnimatedOutlet />}
            </SidebarInset>
          </div>
        </SidebarProvider>
        <CommandMenu />
      </SearchProvider>
    </LayoutProvider>
  )
}
