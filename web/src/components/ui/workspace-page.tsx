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
import { ArrowLeft } from 'lucide-react'
import { createContext, useContext, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

// Keep the navigation inside the active focus boundary of nested editing steps.
export const WorkspaceHeader = createContext<ReactNode>(null)

export function WorkspacePageBar(props: { children: ReactNode }) {
  const header = useContext(WorkspaceHeader)
  return (
    <>
      {header}
      <div data-slot='workspace-actions'>{props.children}</div>
    </>
  )
}

export function PageBackButton(props: React.ComponentProps<typeof Button>) {
  const { t } = useTranslation()
  return (
    <Button
      type='button'
      size='sm'
      variant='ghost'
      className='bg-muted rounded-tile min-h-10 max-w-20 px-3'
      {...props}
    >
      <ArrowLeft aria-hidden className='rtl:rotate-180' />
      <span className='truncate'>{t('Back')}</span>
    </Button>
  )
}
