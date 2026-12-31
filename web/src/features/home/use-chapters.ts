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
import {
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react'
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'

export const chapters = [
  { id: 'intro', labelKey: 'Introduction' },
  { id: 'models', labelKey: 'Model selection' },
  { id: 'flow', labelKey: 'Request flow' },
  { id: 'insights', labelKey: 'Observability' },
  { id: 'connect', labelKey: 'Connect' },
] as const

export type Chapter = (typeof chapters)[number]['id']

type ChapterBounds = { top: number; bottom: number }

export function useChapters(
  track: RefObject<HTMLDivElement | null>,
  reduce: boolean
) {
  const navigate = useNavigate()
  const hash = useLocation({ select: (location) => location.hash })
  const [active, setActive] = useState(0)
  const stops = useRef<ChapterBounds[]>([])
  const { scrollY } = useScroll()
  const position = useMotionValue(0)
  const stageHeight = useMotionValue(0)
  const readingOffset = useMotionValue(0)
  const progress = useSpring(position, {
    stiffness: 460,
    damping: 39,
    mass: 0.85,
  })
  // Extra height belongs to reading. Only the final viewport of each
  // chapter drives the transition, in either direction.
  const update = useCallback(
    (y: number) => {
      const height = stageHeight.get()
      const sections = stops.current
      if (!height || !sections.length) return
      const last = sections.length - 1
      let index = 0
      while (index < last && y >= sections[index + 1].top) index++
      const { top, bottom } = sections[index]
      const extra = Math.max(0, bottom - top - height)
      const distance = Math.max(0, y - top)
      readingOffset.set(Math.min(distance, extra))
      position.set(
        index === last ? last : index + Math.max(0, distance - extra) / height
      )
    },
    [position, stageHeight, readingOffset]
  )
  useMotionValueEvent(scrollY, 'change', update)
  const chapter = useTransform(position, Math.round)
  useMotionValueEvent(chapter, 'change', setActive)

  useLayoutEffect(() => {
    const root = track.current
    if (!root) return
    const sections = [...root.querySelectorAll<HTMLElement>('section[id]')]
    const stage = root.querySelector('.home-stage')
    const measure = () => {
      // Keep an aligned chapter on resize. When the document shrinks, the
      // browser may have clamped scrollY before delivering the resize event.
      const atBottom =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1
      const beforeResize = atBottom
        ? Math.max(scrollY.get(), window.scrollY)
        : window.scrollY
      const anchored = stops.current.findIndex(
        ({ top }) => Math.abs(top - beforeResize) < 2
      )
      const top = root.getBoundingClientRect().top
      stops.current = sections.map((item) => {
        const rect = item.getBoundingClientRect()
        return { top: rect.top - top, bottom: rect.bottom - top }
      })
      stageHeight.set(
        stage?.getBoundingClientRect().height || window.innerHeight
      )
      if (
        anchored > 0 &&
        Math.abs(window.scrollY - stops.current[anchored].top) >= 2
      ) {
        sections[anchored].scrollIntoView({
          block: 'start',
          behavior: 'instant',
        })
      }
      update(window.scrollY)
      progress.jump(position.get())
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    if (stage) observer.observe(stage)
    for (const section of sections) observer.observe(section)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [track, position, progress, scrollY, stageHeight, update, reduce])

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
    target?.scrollIntoView?.({
      block: 'start',
      behavior: reduce ? 'auto' : 'smooth',
    })
  }

  useLayoutEffect(() => {
    const restore = () => {
      const id = window.location.hash.slice(1)
      const step = chapters.find((item) => item.id === id)
      if (step) {
        track.current
          ?.querySelector(`#${step.id}`)
          ?.scrollIntoView?.({ block: 'start', behavior: 'auto' })
      }
    }
    restore()
    window.addEventListener('hashchange', restore)
    return () => window.removeEventListener('hashchange', restore)
  }, [track])

  return { active, progress, position, jump, stageHeight, readingOffset }
}
