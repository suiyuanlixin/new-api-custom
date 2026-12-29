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
    <PublicLayout
      frame='unframed'
      headerProps={{
        containerClassName:
          'max-w-[calc(80rem+2rem)] md:max-w-[calc(80rem+3rem)] xl:max-w-[calc(80rem+4rem)]',
      }}
      mainClassName='flex flex-1 px-4 pt-20 pb-3 md:px-6 md:pt-24 md:pb-4 xl:px-8'
      footer={<Footer />}
      overlayHeader
    >
      <Hero isAuthenticated={signedIn} />
    </PublicLayout>
  )
}
