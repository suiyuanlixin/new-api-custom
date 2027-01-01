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
import {
  Children,
  Fragment,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  type ElementType,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageHeader } from '@/components/layout/components/section-page-header'
import { Button } from '@/components/ui/button'

// Keep the navigation inside the active focus boundary of nested editing steps.
export const WorkspaceHeader = createContext<ReactNode>(null)
export const WorkspaceBackDisabled = createContext(false)

type PageSlot = { children?: ReactNode; className?: string }

// Only transparent fragments may group page slots. Keep forms and nested
// dialogs intact so their controls retain the original submit/focus boundary.
function pageSlots(children: ReactNode): ReactNode[] {
  return (
    Children.map(children, (child) =>
      isValidElement<PageSlot>(child) && child.type === Fragment
        ? pageSlots(child.props.children)
        : child
    ) ?? []
  )
}

export function WorkspacePageBar(props: {
  children: ReactNode
  back: ReactNode
  header: ElementType
  title: ElementType
  footer?: ElementType
}) {
  const header = useContext(WorkspaceHeader)
  const body: ReactNode[] = []
  let title: ReactNode
  let description: ReactNode
  let actions: ReactNode
  for (const child of pageSlots(props.children)) {
    if (isValidElement<PageSlot>(child) && child.type === props.header) {
      const parts = Children.toArray(child.props.children)
      const heading = parts.find(
        (part) => isValidElement(part) && part.type === props.title
      )
      if (heading && !child.props.className?.includes('sr-only')) {
        title = cloneElement(child, {}, heading)
        description = parts.filter((part) => part !== heading)
      } else {
        title = child
      }
    } else if (isValidElement(child) && child.type === props.footer) {
      actions = child
    } else {
      body.push(child)
    }
  }
  return (
    <>
      {header}
      <SectionPageHeader
        titleAsChild
        title={title}
        description={description}
        actions={
          <>
            {props.back}
            {actions}
          </>
        }
      />
      {body}
    </>
  )
}

export function PageBackButton(props: React.ComponentProps<typeof Button>) {
  const { t } = useTranslation()
  return (
    <Button type='button' variant='secondary' {...props}>
      <ArrowLeft aria-hidden className='rtl:rotate-180' />
      {t('Back')}
    </Button>
  )
}
