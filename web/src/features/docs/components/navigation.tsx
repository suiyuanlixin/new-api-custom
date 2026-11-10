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
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import type { DocsPage } from '../lib/search'

type DocsNavigationProps = {
  pages: readonly { id: DocsPage; title: string; group: string }[]
  currentPage: DocsPage
  mobile?: boolean
  onNavigate?: () => void
}

export function DocsNavigation(props: DocsNavigationProps) {
  const { t } = useTranslation()
  const groups = [...new Set(props.pages.map((page) => page.group))]
  const linkClassName = cn(
    'block rounded-lg px-2 py-2 text-sm leading-relaxed wrap-anywhere transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring',
    props.mobile && 'px-3'
  )

  return (
    <nav
      aria-label={
        props.mobile
          ? t('Mobile documentation navigation')
          : t('Documentation navigation')
      }
      className='space-y-3'
    >
      {groups.map((group) => (
        <section key={group}>
          <h2
            className={cn(
              'text-muted-foreground px-2 py-1.5 text-xs font-medium',
              props.mobile && 'px-3'
            )}
          >
            {group}
          </h2>
          <ul className='space-y-1'>
            {props.pages
              .filter((page) => page.group === group)
              .map((page) => (
                <li key={page.id}>
                  <Link
                    to='/docs'
                    search={{ page: page.id }}
                    onClick={props.onNavigate}
                    aria-current={
                      props.currentPage === page.id ? 'page' : undefined
                    }
                    className={cn(
                      linkClassName,
                      props.currentPage === page.id &&
                        'bg-sidebar-accent text-sidebar-accent-foreground font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
                    )}
                  >
                    {page.title}
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <section>
        <h2
          className={cn(
            'text-muted-foreground px-2 py-1.5 text-xs font-medium',
            props.mobile && 'px-3'
          )}
        >
          {t('Legal')}
        </h2>
        <ul className='space-y-1'>
          <li>
            <Link
              to='/user-agreement'
              className={linkClassName}
              onClick={props.onNavigate}
            >
              <span className='flex items-center justify-between gap-2'>
                {t('User Agreement')}
                <ArrowUpRight
                  className='text-muted-foreground size-3.5 shrink-0'
                  aria-hidden='true'
                />
              </span>
            </Link>
          </li>
          <li>
            <Link
              to='/privacy-policy'
              className={linkClassName}
              onClick={props.onNavigate}
            >
              <span className='flex items-center justify-between gap-2'>
                {t('Privacy Policy')}
                <ArrowUpRight
                  className='text-muted-foreground size-3.5 shrink-0'
                  aria-hidden='true'
                />
              </span>
            </Link>
          </li>
        </ul>
      </section>
    </nav>
  )
}
