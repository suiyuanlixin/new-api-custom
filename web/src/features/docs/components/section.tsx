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

import { CopyButton } from '@/components/copy-button'

export function DocSection(props: {
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <section
      id={props.id}
      aria-labelledby={`${props.id}-title`}
      className='editorial-section scroll-mt-28 space-y-4 pt-4 first:border-0 first:pt-0'
    >
      <h2
        id={`${props.id}-title`}
        className='text-xl font-semibold tracking-tight'
      >
        {props.title}
      </h2>
      <div className='text-muted-foreground space-y-4 text-sm leading-7 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-3 [&_ol]:pl-5'>
        {props.children}
      </div>
    </section>
  )
}

export function EndpointValue(props: { label: string; value: string }) {
  const { t } = useTranslation()
  return (
    <div className='editorial-section space-y-2 py-3'>
      <p className='text-foreground text-xs font-medium'>{props.label}</p>
      <div className='flex min-w-0 items-center gap-3'>
        <code className='text-foreground min-w-0 flex-1 font-mono text-sm wrap-anywhere'>
          {props.value}
        </code>
        <CopyButton
          value={props.value}
          aria-label={t('Copy {{label}}', { label: props.label })}
        />
      </div>
    </div>
  )
}
