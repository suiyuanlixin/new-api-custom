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
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

type DocsColumnsProps = {
  navigation: ReactNode
  children: ReactNode
  tableOfContents: ReactNode
  loading?: boolean
}

export function DocsColumns(props: DocsColumnsProps) {
  const { t } = useTranslation()
  return (
    <div
      role={props.loading ? 'status' : undefined}
      aria-busy={props.loading}
      aria-label={props.loading ? t('Loading...') : undefined}
      className='mx-auto grid max-w-7xl grid-cols-1 items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_13rem]'
    >
      <aside
        aria-label={t('Docs')}
        aria-hidden={props.loading}
        className='flex min-w-0 flex-col gap-4 lg:sticky lg:top-(--page-top)'
      >
        {props.navigation}
      </aside>
      <article
        aria-labelledby={props.loading ? undefined : 'docs-title'}
        aria-hidden={props.loading}
        className='editorial-section editorial-masthead min-w-0 py-4 sm:px-3 sm:py-5 lg:px-4'
      >
        {props.children}
      </article>
      <aside
        aria-hidden={props.loading}
        className='hidden min-w-0 xl:sticky xl:top-(--page-top) xl:block'
      >
        {props.tableOfContents}
      </aside>
    </div>
  )
}
