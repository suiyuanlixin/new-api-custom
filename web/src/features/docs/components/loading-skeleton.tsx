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
        className='mx-auto max-w-7xl lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-7 xl:grid-cols-[15rem_minmax(0,1fr)_13rem] xl:gap-8'
      >
        <aside aria-hidden='true' className='mb-4 min-w-0 lg:mb-0'>
          <div className='flex flex-col gap-4 lg:sticky lg:top-24'>
            <Card
              data-card-hover='false'
              className='gap-0 py-2 shadow-sm lg:py-3'
            >
              <CardHeader className='flex flex-row items-center justify-between gap-2 px-3 lg:grid lg:gap-3 lg:px-2'>
                <div className='px-2'>
                  <Skeleton className='h-7 w-14' />
                </div>
                <div className='flex shrink-0 items-center gap-1 lg:hidden'>
                  <Skeleton className='size-9 rounded-lg' />
                  <Skeleton className='size-9 rounded-lg' />
                </div>
                <Skeleton className='hidden h-11 w-full rounded-xl lg:block' />
              </CardHeader>
            </Card>
            <Card
              data-card-hover='false'
              className='hidden gap-0 py-2 shadow-sm lg:flex'
            >
              <CardContent className='max-h-[calc(100svh-17rem)] overflow-hidden px-2'>
                <div className='hidden space-y-3 lg:block'>
                  {[
                    { id: 'getting-started', count: 2 },
                    { id: 'setup', count: 3 },
                    { id: 'help', count: 2 },
                    { id: 'legal', count: 2 },
                  ].map((group) => (
                    <div key={group.id}>
                      <div className='px-2 py-1.5'>
                        <Skeleton className='h-4 w-20' />
                      </div>
                      {Array.from({ length: group.count }, (_, item) => (
                        <div key={item} className='px-2 py-2'>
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
          <div className='max-w-3xl min-w-0 pb-12'>
            <div className='mb-9 space-y-4 border-b pb-8'>
              <Skeleton className='h-4 w-40 max-w-full' />
              <Skeleton className='h-9 w-96 max-w-full sm:h-10' />
            </div>
            <div className='space-y-9'>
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
          <Card
            data-card-hover='false'
            className='sticky top-24 gap-0 py-2 shadow-sm'
          >
            <CardContent className='space-y-1 px-2'>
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
      className='overflow-hidden rounded-2xl border'
    >
      <div
        aria-hidden='true'
        className='flex h-10 items-center justify-between border-b px-4'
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
