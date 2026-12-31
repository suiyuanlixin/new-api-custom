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
import { createLink } from '@tanstack/react-router'
import { useEffect, useState, type ComponentPropsWithRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

import type { DocumentationPage } from '../lib/content'

// The router marks matching page links as current even when the visible
// section differs from the URL hash after scrolling.
const SectionLink = createLink(function SectionAnchor({
  current,
  ...props
}: ComponentPropsWithRef<'a'> & { current: boolean }) {
  return <a {...props} aria-current={current ? 'location' : undefined} />
})

export function TableOfContents(props: {
  page: DocumentationPage
  hash: string
}) {
  const { t } = useTranslation()
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const anchor = props.page.sections.find(
    (section) => section.id === props.hash
  )
  const target = anchor?.id ?? props.page.sections[0].id
  const [previousTarget, setPreviousTarget] = useState(target)
  const [activeId, setActiveId] = useState(target)
  if (previousTarget !== target) {
    setPreviousTarget(target)
    setActiveId(target)
  }
  useEffect(() => {
    const sections = props.page.sections
      .map((section) => document.querySelector<HTMLElement>(`#${section.id}`))
      .filter((section) => section !== null)
    if (!sections.length) return
    const linkedSection = sections.find((section) => section.id === props.hash)
    const root = document.documentElement
    let frame: number | undefined
    // Follow the same reading position as scrollIntoView, including both
    // the fixed site header and the article's own scroll margin.
    const update = () => {
      frame = undefined
      const header =
        Number.parseFloat(getComputedStyle(root).scrollPaddingTop) || 0
      const margin =
        Number.parseFloat(getComputedStyle(sections[0]).scrollMarginTop) || 0
      const atEnd = window.scrollY + window.innerHeight >= root.scrollHeight - 1
      if (atEnd && linkedSection) {
        const rect = linkedSection.getBoundingClientRect()
        // The last few headings can share the same clamped scroll position.
        if (rect.top >= header && rect.top < window.innerHeight) {
          setActiveId(linkedSection.id)
          return
        }
      }
      const readingLine =
        atEnd && window.scrollY > 0 ? window.innerHeight : header + margin + 1
      let current = sections[0]
      for (const section of sections) {
        if (section.getBoundingClientRect().top > readingLine) break
        current = section
      }
      setActiveId(current.id)
    }
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(update)
    }
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(schedule)
    for (const section of sections) observer?.observe(section)
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer?.disconnect()
    }
  }, [props.page, props.hash])
  return (
    <Card data-card-hover='false' className='sticky top-24 gap-0 py-3'>
      <CardContent className='max-h-[calc(100svh-12rem)] overflow-y-auto px-3'>
        <nav aria-label={t('On this page')} className='space-y-1'>
          {props.page.sections.map((section) => (
            <SectionLink
              key={section.id}
              current={activeId === section.id}
              activeOptions={{ includeHash: true }}
              to='/docs'
              search={{ page: props.page.id }}
              hash={section.id}
              resetScroll={false}
              hashScrollIntoView={{
                behavior: reduceMotion ? 'auto' : 'smooth',
                block: 'start',
              }}
              onClick={(event) => {
                if (
                  event.button === 0 &&
                  !event.ctrlKey &&
                  !event.metaKey &&
                  !event.shiftKey &&
                  !event.altKey
                ) {
                  setActiveId(section.id)
                }
              }}
              className={cn(
                'text-muted-foreground hover:bg-muted hover:text-foreground block rounded-tile px-3 py-1.5 text-sm leading-6 wrap-anywhere focus-visible:outline-2 focus-visible:outline-ring',
                activeId === section.id &&
                  'bg-sidebar-accent text-sidebar-accent-foreground font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
              )}
            >
              {section.statusCode && (
                <code className='mr-1.5 font-mono'>{section.statusCode}</code>
              )}
              {section.title}
            </SectionLink>
          ))}
        </nav>
      </CardContent>
    </Card>
  )
}
