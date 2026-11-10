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
import { Link, useLocation, useSearch } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { MobileSectionNavigation } from '@/components/mobile-section-navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useStatus } from '@/hooks/use-status'
import { useSystemConfig } from '@/hooks/use-system-config'

import { DocsArticle } from './components/article'
import { DocsNavigation } from './components/navigation'
import { DocsSearch } from './components/search'
import { TableOfContents } from './components/table-of-contents'
import { getDocumentation } from './lib/content'

export function Docs() {
  return (
    <PublicLayout>
      <DocsContent />
    </PublicLayout>
  )
}

export function DocsContent() {
  const { t } = useTranslation()
  const { page } = useSearch({ from: '/docs' })
  const hash = useLocation({ select: (location) => location.hash })
  const { status } = useStatus()
  const { systemName } = useSystemConfig()
  const [navigationOpen, setNavigationOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const compact = useMediaQuery('(max-width: 1023px)')
  const handleSearchOpenChange = useCallback((open: boolean) => {
    setSearchOpen(open)
    if (open) setNavigationOpen(false)
  }, [])
  useEffect(() => {
    if (!compact) setNavigationOpen(false)
  }, [compact])
  const configuredAddress =
    typeof status?.server_address === 'string'
      ? status.server_address.trim()
      : ''
  const serverUrl = (configuredAddress || window.location.origin).replace(
    /\/+$/,
    ''
  )
  const pages = useMemo(() => getDocumentation(t, systemName), [t, systemName])
  const pageIndex = pages.findIndex((item) => item.id === page)
  const current = pages[pageIndex]
  const previous = pages[pageIndex - 1]
  const next = pages[pageIndex + 1]

  return (
    <div className='mx-auto max-w-7xl lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-7 xl:grid-cols-[15rem_minmax(0,1fr)_13rem] xl:gap-8'>
      <aside aria-label={t('Docs')} className='mb-4 min-w-0 lg:mb-0'>
        {compact ? (
          <MobileSectionNavigation
            title={t('Docs')}
            currentTitle={current.title}
            navigationLabel={t('Browse documentation')}
            dialogTitle={t('Documentation navigation')}
            search={
              <DocsSearch
                pages={pages}
                compact
                onOpenChange={handleSearchOpenChange}
              />
            }
            open={navigationOpen}
            onOpenChange={setNavigationOpen}
            finalFocus={searchOpen ? false : undefined}
          >
            <DocsNavigation
              pages={pages}
              currentPage={page}
              mobile
              onNavigate={() => setNavigationOpen(false)}
            />
          </MobileSectionNavigation>
        ) : (
          <div className='flex flex-col gap-4 lg:sticky lg:top-24'>
            <Card data-card-hover='false' className='gap-0 py-3 shadow-sm'>
              <CardHeader className='gap-3 px-2'>
                <CardTitle className='px-2 text-lg font-semibold'>
                  {t('Docs')}
                </CardTitle>
                <DocsSearch pages={pages} />
              </CardHeader>
            </Card>
            <Card data-card-hover='false' className='gap-0 py-2 shadow-sm'>
              <CardContent className='max-h-[calc(100svh-17rem)] overflow-y-auto px-2'>
                <DocsNavigation pages={pages} currentPage={page} />
              </CardContent>
            </Card>
          </div>
        )}
      </aside>
      <div className='min-w-0'>
        <article
          aria-labelledby='docs-title'
          className='max-w-3xl min-w-0 pb-12'
        >
          <header className='mb-9 space-y-4 border-b pb-8'>
            <div className='text-muted-foreground flex flex-wrap items-center gap-2 text-xs font-medium'>
              <span>{t('Docs')}</span>
              <span aria-hidden='true'>/</span>
              <span>{current.group}</span>
            </div>
            <h1
              id='docs-title'
              className='text-3xl font-semibold tracking-tight wrap-anywhere sm:text-4xl'
            >
              {current.title}
            </h1>
          </header>
          <DocsArticle
            key={page}
            page={current}
            serverUrl={serverUrl}
            hash={hash}
          />
          <nav
            aria-label={t('Article navigation')}
            className='mt-12 grid grid-cols-1 gap-3 border-t pt-6 sm:grid-cols-2'
          >
            {previous ? (
              <Link
                to='/docs'
                search={{ page: previous.id }}
                className='hover:bg-muted flex min-w-0 items-center gap-3 rounded-xl border p-4 transition-colors'
              >
                <ArrowLeft className='size-4 shrink-0' aria-hidden='true' />
                <span className='min-w-0'>
                  <span className='text-muted-foreground mb-1 block text-xs'>
                    {t('Previous')}
                  </span>
                  <span className='block text-sm font-medium wrap-anywhere'>
                    {previous.title}
                  </span>
                </span>
              </Link>
            ) : (
              <div className='hidden sm:block' />
            )}
            {next && (
              <Link
                to='/docs'
                search={{ page: next.id }}
                className='hover:bg-muted flex min-w-0 items-center justify-between gap-3 rounded-xl border p-4 transition-colors'
              >
                <span className='min-w-0'>
                  <span className='text-muted-foreground mb-1 block text-xs'>
                    {t('Next')}
                  </span>
                  <span className='block text-sm font-medium wrap-anywhere'>
                    {next.title}
                  </span>
                </span>
                <ArrowRight className='size-4 shrink-0' aria-hidden='true' />
              </Link>
            )}
          </nav>
        </article>
      </div>
      <aside className='hidden xl:block'>
        <TableOfContents key={page} page={current} hash={hash} />
      </aside>
    </div>
  )
}
