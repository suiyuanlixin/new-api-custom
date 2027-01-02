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
import { useLocation, useNavigate } from '@tanstack/react-router'
import { useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

import { observeChapterGestures, type ChapterBounds } from './chapter-gestures'

export const chapters = [
  { id: 'intro', labelKey: 'Introduction' },
  { id: 'models', labelKey: 'Model selection' },
  { id: 'flow', labelKey: 'Request flow' },
  { id: 'insights', labelKey: 'Observability' },
  { id: 'connect', labelKey: 'Connect' },
] as const

export type Chapter = (typeof chapters)[number]['id']

export function useChapters(
  track: RefObject<HTMLDivElement | null>,
  reduce: boolean
) {
  const navigate = useNavigate()
  const hash = useLocation({ select: (location) => location.hash })
  const [active, setActive] = useState(0)
  const [settled, setSettled] = useState(true)
  const layout = useRef({ sections: [] as ChapterBounds[], height: 0 })
  const gestures = useRef<ReturnType<typeof observeChapterGestures> | null>(
    null
  )
  const position = useMotionValue(0)
  const readingOffset = useMotionValue(0)
  const panelOffset = useMotionValue(0)
  const chapter = useTransform(position, Math.round)
  const aligned = useTransform(position, Number.isInteger)
  useMotionValueEvent(chapter, 'change', setActive)
  useMotionValueEvent(aligned, 'change', setSettled)

  useLayoutEffect(() => {
    const root = track.current
    if (!root) return
    const panels = [...root.querySelectorAll<HTMLElement>('.home-page')]
    const stage = root.querySelector('.home-stage')
    const pages = root.querySelector('.home-pages')
    const surface = root.closest('.home-main')?.parentElement
    const footer = surface?.querySelector<HTMLElement>(':scope > .home-footer')
    let pagesHeight = 0
    let previousY = window.scrollY

    // Extra height belongs to reading. Only the final viewport of a
    // chapter interpolates between scenes, in either direction.
    const update = () => {
      const { sections, height } = layout.current
      if (!height || !sections.length) return
      const y = window.scrollY
      previousY = y
      let index = 0
      while (
        index + 1 < sections.length &&
        y >= sections[index + 1].top - 0.5
      ) {
        index++
      }
      const { top, bottom } = sections[index]
      const end = Math.max(top, bottom - height)
      const offset = Math.max(0, Math.min(y, end) - top)
      readingOffset.set(offset)
      // On mobile the dynamic viewport can be taller than the artwork.
      // The text layer unpins earlier, so let native scrolling take over.
      const lastPanel = index === sections.length - 1
      panelOffset.set(
        lastPanel
          ? Math.min(offset, Math.max(0, bottom - top - pagesHeight))
          : offset
      )
      const turning = index + 1 < sections.length && y > end + 0.5
      position.set(turning ? index + (y - end) / height : index)
    }

    const measure = () => {
      // The footer overlaps the last chapter. Reserve the actual border box,
      // including wrapped links and the bottom safe area, before measuring it.
      const footerHeight = footer?.getBoundingClientRect().height
      if (footerHeight) {
        surface?.style.setProperty('--footer-space', `${footerHeight}px`)
      }
      // Use the untransformed panel boxes, even during an interrupted turn.
      const height = stage?.getBoundingClientRect().height || window.innerHeight
      pagesHeight = pages?.getBoundingClientRect().height || height
      const previous = layout.current
      const beforeResize =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1
          ? Math.max(previousY, window.scrollY)
          : window.scrollY
      const target = gestures.current?.destination ?? beforeResize
      let bottom = 0
      const sections = panels.map((panel) => {
        const top = bottom
        bottom += panel.getBoundingClientRect().height
        return { top, bottom }
      })
      layout.current = { sections, height }
      if (!reduce) root.style.setProperty('--chapters-height', `${bottom}px`)
      // A viewport change can interrupt either direction of a turn. Keep
      // the intended chapter edge, including the bottom of a tall article.
      const anchored = previous.sections.findIndex(
        ({ top, bottom }) =>
          target >= top - 0.5 && target <= bottom - previous.height + 0.5
      )
      if (anchored >= 0) {
        const prior = previous.sections[anchored]
        const next = sections[anchored]
        const end = Math.max(next.top, next.bottom - height)
        const atEnd =
          prior.bottom - prior.top > previous.height + 1 &&
          Math.abs(target - prior.bottom + previous.height) < 1
        const top = atEnd
          ? end
          : Math.min(end, next.top + Math.max(0, target - prior.top))
        if (Math.abs(top - target) < 1) {
          update()
          return
        }
        gestures.current?.cancel()
        if (reduce) {
          panels[anchored].scrollIntoView({
            block: 'start',
            behavior: 'instant',
          })
        } else {
          window.scrollTo({ top, behavior: 'instant' })
        }
      }
      update()
    }

    measure()
    if (!reduce) {
      gestures.current = observeChapterGestures(root, () => layout.current)
    }
    const observer = new ResizeObserver(measure)
    if (footer) observer.observe(footer, { box: 'border-box' })
    if (stage) observer.observe(stage)
    if (pages && !reduce) observer.observe(pages)
    for (const panel of panels) observer.observe(panel)
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      gestures.current?.destroy()
      gestures.current = null
      observer.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', measure)
      root.style.removeProperty('--chapters-height')
      surface?.style.removeProperty('--footer-space')
    }
  }, [track, position, readingOffset, panelOffset, reduce])

  // Follow the native tab order, including controls below a tall panel's fold.
  const reveal = (index: number, target: HTMLElement) => {
    const { sections, height } = layout.current
    const panel = target.closest('.home-inner')
    if (!panel || !sections[index]) return
    gestures.current?.cancel()
    const { top, bottom } = sections[index]
    const box = target.getBoundingClientRect()
    const origin = panel.getBoundingClientRect().top
    const inset = Number.parseFloat(getComputedStyle(panel).paddingTop) || 0
    const low = Math.max(0, box.bottom - origin - height + 16)
    const high = Math.max(low, box.top - origin - inset)
    const offset = Math.max(low, Math.min(window.scrollY - top, high))
    const y = top + Math.min(offset, Math.max(0, bottom - top - height))
    if (Math.abs(window.scrollY - y) > 0.5) {
      window.scrollTo({ top: y, behavior: 'instant' })
    }
  }

  const jump = (id: Chapter) => {
    if (hash !== id) {
      void navigate({
        to: '/',
        hash: id,
        resetScroll: false,
        hashScrollIntoView: false,
      })
    }
    const target = track.current?.querySelector<HTMLElement>(`#${id}`)
    target?.focus({ preventScroll: true })
    const index = chapters.findIndex((item) => item.id === id)
    const section = layout.current.sections[index]
    if (!gestures.current || !section) {
      target?.scrollIntoView?.({ block: 'start', behavior: 'auto' })
    } else if (id === 'intro' || Math.abs(position.get() - index) <= 1) {
      gestures.current.goTo(section.top)
    } else {
      // Nonadjacent shortcuts still take the reader directly to their section.
      gestures.current.cancel()
      window.scrollTo({ top: section.top, behavior: 'instant' })
    }
  }

  useLayoutEffect(() => {
    const restore = () => {
      const id = window.location.hash.slice(1)
      const index = chapters.findIndex((item) => item.id === id)
      if (index < 0) return
      const section = layout.current.sections[index]
      if (gestures.current && section) {
        gestures.current.cancel()
        window.scrollTo({ top: section.top, behavior: 'instant' })
      } else {
        track.current
          ?.querySelector(`#${id}`)
          ?.scrollIntoView?.({ block: 'start', behavior: 'auto' })
      }
    }
    restore()
    window.addEventListener('hashchange', restore)
    return () => window.removeEventListener('hashchange', restore)
  }, [track])

  return { active, settled, position, jump, reveal, readingOffset, panelOffset }
}
