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
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

import type { DocumentationPage } from '../lib/content'

export function TableOfContents(props: {
  page: DocumentationPage
  hash: string
}) {
  const { t } = useTranslation()
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [activeId, setActiveId] = useState(
    props.hash || props.page.sections[0].id
  )
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActiveId(visible[0].target.id)
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: 0 }
    )
    for (const section of props.page.sections) {
      const element = document.querySelector(`#${section.id}`)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [props.page])
  return (
    <Card
      data-card-hover='false'
      className='sticky top-24 gap-0 py-2 shadow-sm'
    >
      <CardContent className='max-h-[calc(100svh-12rem)] overflow-y-auto px-2'>
        <nav aria-label={t('On this page')} className='space-y-1'>
          {props.page.sections.map((section) => (
            <Link
              key={section.id}
              to='/docs'
              search={{ page: props.page.id }}
              hash={section.id}
              resetScroll={false}
              hashScrollIntoView={{
                behavior: reduceMotion ? 'auto' : 'smooth',
                block: 'start',
              }}
              onClick={() => setActiveId(section.id)}
              aria-current={activeId === section.id ? 'location' : undefined}
              className={cn(
                'text-muted-foreground hover:bg-muted hover:text-foreground block rounded-lg px-3 py-1.5 text-xs leading-6 wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring',
                activeId === section.id &&
                  'bg-sidebar-accent text-sidebar-accent-foreground font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
              )}
            >
              {section.statusCode && (
                <code className='mr-1.5 font-mono'>{section.statusCode}</code>
              )}
              {section.title}
            </Link>
          ))}
        </nav>
      </CardContent>
    </Card>
  )
}
