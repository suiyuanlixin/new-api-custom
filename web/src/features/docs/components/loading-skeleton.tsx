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

import { PublicLayout } from '@/components/layout'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function DocsLoadingSkeleton() {
  const { t } = useTranslation()
  return (
    <PublicLayout>
      <div
        role='status'
        aria-busy='true'
        aria-label={t('Loading...')}
        className='mx-auto grid max-w-7xl grid-cols-1 gap-3 md:gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_13rem]'
      >
        <aside aria-hidden='true' className='min-w-0'>
          <div className='flex flex-col gap-4 lg:sticky lg:top-24'>
            <Card
              data-card-hover='false'
              className='lg:rounded-panel gap-0 rounded-2xl py-2 lg:py-3'
            >
              <CardHeader className='flex flex-row items-center justify-between gap-2 px-2 lg:grid lg:gap-3 lg:px-3'>
                <div className='px-3 lg:px-2'>
                  <Skeleton className='h-7 w-14' />
                </div>
                <div className='flex shrink-0 items-center gap-1 lg:hidden'>
                  <Skeleton className='size-9 rounded-xl' />
                  <Skeleton className='size-9 rounded-xl' />
                </div>
                <Skeleton className='hidden h-11 w-full rounded-xl lg:block' />
              </CardHeader>
            </Card>
            <Card data-card-hover='false' className='hidden gap-0 py-3 lg:flex'>
              <CardContent className='max-h-[calc(100svh-17rem)] overflow-hidden px-3'>
                <div className='hidden space-y-3 lg:block'>
                  {[
                    { id: 'getting-started', count: 2 },
                    { id: 'setup', count: 3 },
                    { id: 'help', count: 2 },
                    { id: 'legal', count: 2 },
                  ].map((group) => (
                    <div key={group.id}>
                      <div className='px-3 py-1.5'>
                        <Skeleton className='h-4 w-20' />
                      </div>
                      {Array.from({ length: group.count }, (_, item) => (
                        <div key={item} className='px-3 py-2'>
                          <Skeleton className='h-5 w-full' />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </aside>
        <div aria-hidden='true' className='min-w-0'>
          <div className='bg-card rounded-business shadow-panel min-w-0 p-4 wrap-anywhere md:p-6'>
            <div className='mb-5 space-y-3 md:mb-6'>
              <Skeleton className='h-4 w-40 max-w-full' />
              <Skeleton className='h-8 w-96 max-w-full sm:h-9' />
            </div>
            <div className='space-y-6 md:space-y-8'>
              <div className='space-y-2'>
                <Skeleton className='h-6 w-full' />
                <Skeleton className='h-6 w-4/5' />
              </div>
              {Array.from({ length: 3 }, (_, section) => (
                <div key={section} className='space-y-5'>
                  <Skeleton className='h-7 w-56 max-w-full' />
                  <div className='space-y-3'>
                    <Skeleton className='h-4 w-full' />
                    <Skeleton className='h-4 w-full' />
                    <Skeleton className='h-4 w-3/4' />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <aside aria-hidden='true' className='hidden xl:block'>
          <Card data-card-hover='false' className='sticky top-24 gap-0 py-3'>
            <CardContent className='space-y-1 px-3'>
              {Array.from({ length: 5 }, (_, item) => (
                <div key={item} className='px-3 py-1.5'>
                  <Skeleton className='h-6 w-full' />
                </div>
              ))}
            </CardContent>
          </Card>
        </aside>
      </div>
    </PublicLayout>
  )
}

export function RequestExampleSkeleton() {
  const { t } = useTranslation()
  return (
    <div
      role='status'
      aria-busy='true'
      aria-label={t('Loading...')}
      className='bg-muted rounded-tile overflow-hidden'
    >
      <div
        aria-hidden='true'
        className='bg-secondary flex h-10 items-center justify-between px-4'
      >
        <Skeleton className='h-4 w-12' />
        <Skeleton className='size-4' />
      </div>
      <div aria-hidden='true' className='p-4'>
        <Skeleton className='h-6 w-full' />
        <Skeleton className='h-6 w-3/4' />
      </div>
    </div>
  )
}
