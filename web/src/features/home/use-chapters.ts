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
} from 'motion/react'
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

export const chapters = [
  { id: 'intro', labelKey: 'Introduction' },
  { id: 'models', labelKey: 'Model selection' },
  { id: 'flow', labelKey: 'Request flow' },
  { id: 'insights', labelKey: 'Observability' },
  { id: 'connect', labelKey: 'Connect' },
] as const

export type Chapter = (typeof chapters)[number]['id']

/** Interpolate between the real chapter tops, including wrapped translations. */
function chapterAt(top: number, stops: number[]) {
  for (let i = 1; i < stops.length; i++) {
    if (top < stops[i]) {
      return (
        i - 1 + Math.max(0, (top - stops[i - 1]) / (stops[i] - stops[i - 1]))
      )
    }
  }
  return Math.max(0, stops.length - 1)
}

export function useChapters(
  track: RefObject<HTMLDivElement | null>,
  reduce: boolean
) {
  const navigate = useNavigate()
  const hash = useLocation({ select: (location) => location.hash })
  const [oversized, setOversized] = useState(false)
  const [active, setActive] = useState(0)
  const stops = useRef<number[]>([])
  const { scrollY } = useScroll()
  const position = useMotionValue(0)
  const progress = useSpring(position, {
    stiffness: 460,
    damping: 39,
    mass: 0.85,
  })
  useMotionValueEvent(scrollY, 'change', (y) =>
    position.set(chapterAt(y, stops.current))
  )
  useMotionValueEvent(position, 'change', (value) =>
    setActive(Math.round(value))
  )

  useLayoutEffect(() => {
    const root = track.current
    if (!root) return
    const sections = [...root.querySelectorAll<HTMLElement>('section[id]')]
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
        (y) => Math.abs(y - beforeResize) < 2
      )
      // Long site names, custom URLs and zoom can outgrow a viewport.
      // Keep those sections in normal flow so their actions remain reachable.
      const inner = root.querySelector('.home-inner')
      if (inner) {
        const minHeight = Number.parseFloat(getComputedStyle(inner).minHeight)
        setOversized(
          sections.some((section) => section.offsetHeight > minHeight + 1)
        )
      }
      const top = root.getBoundingClientRect().top
      stops.current = sections.map(
        (item) => item.getBoundingClientRect().top - top
      )
      if (
        anchored > 0 &&
        Math.abs(window.scrollY - stops.current[anchored]) >= 2
      ) {
        sections[anchored].scrollIntoView({
          block: 'start',
          behavior: 'instant',
        })
      }
      const value = chapterAt(window.scrollY, stops.current)
      position.set(value)
      progress.jump(value)
      setActive(Math.round(value))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const section of sections) observer.observe(section)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [track, position, progress, scrollY])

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

  return { active, progress, position, jump, oversized }
}
