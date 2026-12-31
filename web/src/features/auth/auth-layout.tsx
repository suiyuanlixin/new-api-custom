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
import { PublicLayout } from '@/components/layout'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <PublicLayout
      showAuthButtons={false}
      mainClassName='flex flex-1 items-center justify-center'
    >
      <div
        data-page-motion='entry'
        className='w-full max-w-[480px] min-w-0 py-5 sm:py-10'
      >
        <div className='auth-panel rounded-panel bg-card shadow-panel w-full min-w-0 p-5 sm:p-8'>
          {children}
        </div>
      </div>
    </PublicLayout>
  )
}
