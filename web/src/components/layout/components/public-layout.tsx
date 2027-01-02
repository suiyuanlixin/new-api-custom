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
import { SkipToMain } from '@/components/skip-to-main'
import { cn } from '@/lib/utils'

import type { TopNavLink } from '../types'
import { PublicHeader, type PublicHeaderProps } from './public-header'

type PublicLayoutProps = {
  children: React.ReactNode
  showMainContainer?: boolean
  /** Use a div when the child page already provides the main landmark. */
  mainAs?: 'main' | 'div'
  frame?: 'default' | 'wide' | 'unframed'
  mainClassName?: string
  footer?: React.ReactNode
  overlayHeader?: boolean
  navContent?: React.ReactNode
  headerProps?: Omit<PublicHeaderProps, 'navContent'>
  navLinks?: TopNavLink[]
  showThemeSwitch?: boolean
  showAuthButtons?: boolean
  showNotifications?: boolean
  logo?: React.ReactNode
  siteName?: string
}

export function PublicLayout(props: PublicLayoutProps) {
  const frame = props.frame ?? 'default'
  const MainContainer = props.mainAs ?? 'main'
  const wideWidth = frame === 'wide' ? 'max-w-[1800px]' : undefined
  return (
    <div
      className={cn(
        'relative flex min-h-svh flex-col overflow-x-clip bg-background text-foreground',
        !props.overlayHeader && frame === 'unframed' && 'pt-20'
      )}
    >
      <SkipToMain />
      <PublicHeader
        navContent={props.navContent}
        navLinks={props.navLinks}
        showThemeSwitch={props.showThemeSwitch}
        showAuthButtons={props.showAuthButtons}
        showNotifications={props.showNotifications}
        logo={props.logo}
        siteName={props.siteName}
        containerClassName={wideWidth}
        {...props.headerProps}
      />

      {props.showMainContainer === false ? (
        props.children
      ) : (
        <MainContainer
          id='content'
          data-page-motion={props.overlayHeader ? undefined : 'public'}
          tabIndex={-1}
          className={cn(
            'mx-auto w-full min-w-0 scroll-mt-20 focus:outline-none',
            frame === 'default' &&
              'max-w-7xl px-4 pt-20 pb-6 max-md:max-w-none md:px-6 md:pt-24 xl:px-8',
            wideWidth,
            frame === 'wide' &&
              'px-4 pt-20 pb-8 sm:pb-10 md:px-6 md:pt-24 xl:px-8',
            props.mainClassName
          )}
        >
          {props.children}
        </MainContainer>
      )}
      {props.footer}
    </div>
  )
}
