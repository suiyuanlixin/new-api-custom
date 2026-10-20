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
import { useTranslation } from 'react-i18next'

import { SidebarTrigger } from '@/components/ui/sidebar'
import { useSearch } from '@/context/search-provider'

import type { TopNavLink } from '../types'
import { PublicHeader } from './public-header'

type AppHeaderProps = {
  navLinks?: TopNavLink[]
  showTopNav?: boolean
  leftContent?: React.ReactNode
  /** Search now lives in the console sidebar. */
  showSearch?: boolean
  rightContent?: React.ReactNode
  showNotifications?: boolean
  /** Compatibility flag for the shared light/dark switch. */
  showConfigDrawer?: boolean
  showProfileDropdown?: boolean
}

export function AppHeader(props: AppHeaderProps) {
  const { t } = useTranslation()
  const { navigationTriggerRef } = useSearch()

  return (
    <PublicHeader
      navLinks={props.navLinks}
      showNavigation={props.showTopNav}
      showNotifications={props.showNotifications}
      showThemeSwitch={props.showConfigDrawer}
      showAuthButtons={props.showProfileDropdown}
      containerClassName='max-w-[100rem]'
      leftContent={
        props.leftContent ?? (
          <SidebarTrigger
            ref={navigationTriggerRef}
            className='size-9 shrink-0'
            aria-label={t('Toggle sidebar')}
          />
        )
      }
      rightContent={props.rightContent}
    />
  )
}
