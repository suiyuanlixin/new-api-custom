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
import { Footer } from '@/components/layout/components/footer'
import { useAuthStore } from '@/stores/auth-store'

import { Hero } from './components/sections/hero'

export function Home() {
  const signedIn = useAuthStore((state) => !!state.auth.user)
  return (
    <PublicLayout showMainContainer={false} overlayHeader>
      <div className='flex min-h-dvh flex-col'>
        <main className='flex flex-1'>
          <Hero isAuthenticated={signedIn} />
        </main>
        <Footer />
      </div>
    </PublicLayout>
  )
}
