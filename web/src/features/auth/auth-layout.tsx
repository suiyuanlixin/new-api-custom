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
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { HeaderLogo } from '@/components/layout/components/header-logo'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation()
  const { systemName, logo, loading, logoLoaded } = useSystemConfig()

  return (
    <div className='page-gutter flex min-h-svh flex-col'>
      <header className='border-b-rule mx-auto flex w-full max-w-7xl min-w-0 items-center border-b py-4'>
        <Link
          to='/'
          aria-label={loading ? t('Home') : undefined}
          className='font-display ring-ring flex w-fit max-w-full min-w-0 items-center gap-2 text-lg font-medium wrap-anywhere hover:underline focus-visible:ring-2 focus-visible:outline-none'
        >
          <HeaderLogo
            src={logo}
            alt=''
            loading={loading}
            logoLoaded={logoLoaded}
          />
          {loading ? (
            <Skeleton className='h-6 w-24' />
          ) : (
            <span>{systemName || t('Home')}</span>
          )}
        </Link>
      </header>
      <main className='mx-auto flex w-full max-w-md min-w-0 flex-1 items-center py-8 sm:py-12'>
        <div className='editorial-masthead w-full min-w-0 pt-5'>{children}</div>
      </main>
    </div>
  )
}
