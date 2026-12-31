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
import { useState } from 'react'

import { CommandMenu } from '@/components/command-menu'
import { AnimatedOutlet } from '@/components/page-transition'
import { Search } from '@/components/search'
import { SkipToMain } from '@/components/skip-to-main'
import {
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from '@/components/ui/sidebar'
import { WorkspaceHeader } from '@/components/ui/workspace-page'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { useMediaQuery } from '@/hooks/use-media-query'
import { getCookie } from '@/lib/cookies'
import { useAuthStore } from '@/stores/auth-store'

import { AppHeader } from './app-header'
import { AppSidebar } from './app-sidebar'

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
  // Signed-out pages must not refetch protected queries.
  if (!signedIn) return null

  return (
    <LayoutProvider>
      <SearchProvider>
        <SidebarProvider
          open={sidebarOpen ?? !narrow}
          onOpenChange={setSidebarOpen}
          className='bg-background min-h-svh flex-col [--console-page-height:calc(100svh-5.75rem)] sm:[--console-page-height:calc(100svh-6.25rem)] md:[--console-page-height:calc(100svh-7.25rem)]'
          style={{ '--sidebar-width': '16.5rem' } as React.CSSProperties}
        >
          <ConsoleWorkspace>{props.children}</ConsoleWorkspace>
        </SidebarProvider>
        <CommandMenu />
      </SearchProvider>
    </LayoutProvider>
  )
}

function ConsoleWorkspace(props: AuthenticatedLayoutProps) {
  const { isMobile, setOpenMobile } = useSidebar()
  const editor = useLocation({
    select: (location) =>
      /^\/channels\/(?:new|[^/]+\/edit)\/?$/.test(location.pathname),
  })

  return (
    <>
      <SkipToMain />
      <AppHeader
        mobileMenu={
          isMobile && !editor
            ? {
                render: (links) => <AppSidebar siteNavigation={links} />,
                search: (
                  <Search
                    compact
                    className='rounded-full max-md:size-11 [&_svg]:size-4.5'
                  />
                ),
                onNavigate: () => setOpenMobile(false),
              }
            : undefined
        }
      />
      <div
        data-slot='console-workspace'
        className='mx-auto flex min-h-0 w-full max-w-[1800px] flex-1 flex-col justify-center gap-3 px-4 pt-20 pb-3 sm:pb-5 md:flex-row md:items-start md:gap-4 md:px-6 md:pt-24 xl:px-8'
      >
        {!editor && !isMobile && <AppSidebar />}
        <SidebarInset
          id='content'
          tabIndex={-1}
          className='@container/content mx-0 min-h-(--console-page-height) max-w-none min-w-0 bg-transparent outline-none'
        >
          <WorkspaceHeader value={<AppHeader />}>
            {props.children ?? <AnimatedOutlet />}
          </WorkspaceHeader>
        </SidebarInset>
      </div>
    </>
  )
}
