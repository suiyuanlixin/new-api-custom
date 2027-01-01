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
import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { observeChapterGestures } from '../chapter-gestures'

const layout = {
  height: 800,
  sections: [
    { top: 0, bottom: 800 },
    { top: 800, bottom: 1600 },
    { top: 1600, bottom: 3000 },
    { top: 3000, bottom: 3900 },
  ],
}
const fullPages = {
  height: 800,
  sections: [
    { top: 0, bottom: 800 },
    { top: 800, bottom: 1600 },
    { top: 1600, bottom: 2400 },
    { top: 2400, bottom: 3200 },
    { top: 3200, bottom: 4000 },
  ],
}
let root: HTMLElement
let gestures: ReturnType<typeof observeChapterGestures>
let positions: number[]

beforeEach(() => {
  vi.useFakeTimers()
  root = document.createElement('main')
  document.body.append(root)
  positions = []
  vi.stubGlobal('scrollY', 0)
  vi.spyOn(window, 'scrollTo').mockImplementation(
    (options: ScrollToOptions | number) => {
      if (typeof options !== 'object' || options.top === undefined) return
      positions.push(options.top)
      window.scrollY = options.top
    }
  )
  gestures = observeChapterGestures(root, () => layout)
})

afterEach(() => {
  gestures.destroy()
  root.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it.each([
  { deltaMode: 0, deltaY: 100 },
  { deltaMode: 1, deltaY: 1 },
  { deltaMode: 1, deltaY: 3 },
  { deltaMode: 2, deltaY: 1 },
])(
  'advances exactly one chapter without bouncing on wheel mode $deltaMode',
  (event) => {
    expect(fireEvent.wheel(root, event)).toBe(false)
    vi.advanceTimersByTime(200)
    expect(window.scrollY).toBeGreaterThan(0)
    expect(window.scrollY).toBeLessThan(800)
    fireEvent.wheel(root, event)
    fireEvent.wheel(root, { deltaY: 5 })
    vi.runAllTimers()
    expect(window.scrollY).toBe(800)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  }
)

it('gives the terminal transition more time than the opening in both directions', () => {
  gestures.destroy()
  gestures = observeChapterGestures(root, () => fullPages)
  fireEvent.wheel(root, { deltaY: 100 })
  vi.advanceTimersByTime(740)
  expect(window.scrollY).toBe(800)

  window.scrollY = 2400
  for (const deltaY of [100, -100]) {
    fireEvent.wheel(root, { deltaY })
    vi.advanceTimersByTime(740)
    expect(window.scrollY).toBeGreaterThan(2400)
    expect(window.scrollY).toBeLessThan(3200)
    vi.runAllTimers()
    expect(window.scrollY).toBe(deltaY > 0 ? 3200 : 2400)
  }
})

it('replays each chapter on return to the top and yields to a new wheel gesture', () => {
  gestures.destroy()
  gestures = observeChapterGestures(root, () => fullPages)
  window.scrollY = 3200
  gestures.goTo(0)
  vi.advanceTimersByTime(740)
  expect(window.scrollY).toBeGreaterThan(800)
  expect(window.scrollY).toBeLessThan(3200)
  vi.runAllTimers()
  expect(window.scrollY).toBe(0)
  expect(positions).toEqual([...positions].sort((a, b) => b - a))
  expect([...new Set(positions.map((y) => Math.round(y / 800)))]).toEqual([
    4, 3, 2, 1, 0,
  ])

  window.scrollY = 3200
  gestures.goTo(0)
  vi.advanceTimersByTime(740)
  const interrupted = window.scrollY
  fireEvent.wheel(root, { deltaY: 100 })
  vi.runAllTimers()
  expect(window.scrollY).toBeGreaterThan(interrupted)
  expect(window.scrollY % 800).toBe(0)
})

it('follows small trackpad deltas then snaps on release, ignoring incidental movement', () => {
  fireEvent.wheel(root, { deltaY: 6 })
  vi.runAllTimers()
  expect(window.scrollY).toBe(0)
  for (const deltaY of [10, 12, 14]) fireEvent.wheel(root, { deltaY })
  expect(window.scrollY).toBe(36)
  vi.runAllTimers()
  expect(window.scrollY).toBe(800)
})

it('keeps the same destination when a delayed trackpad tail arrives during the snap', () => {
  for (const deltaY of [10, 30, 5]) fireEvent.wheel(root, { deltaY })
  vi.advanceTimersByTime(280)
  const y = window.scrollY
  fireEvent.wheel(root, { deltaY: 1 })
  vi.advanceTimersByTime(64)
  expect(window.scrollY - y).toBeGreaterThan(1)
  vi.runAllTimers()
  expect(window.scrollY).toBe(800)
})

it('immediately reverses an unfinished turn and cancels pending movement on destroy', () => {
  fireEvent.wheel(root, { deltaY: 90 })
  vi.advanceTimersByTime(180)
  expect(window.scrollY).toBeGreaterThan(0)
  fireEvent.wheel(root, { deltaY: -90 })
  vi.runAllTimers()
  expect(window.scrollY).toBe(0)
  fireEvent.wheel(root, { deltaY: 12 })
  expect(window.scrollY).toBe(12)
  gestures.destroy()
  const stopped = window.scrollY
  expect(fireEvent.wheel(root, { deltaY: 80 })).toBe(true)
  vi.runAllTimers()
  expect(window.scrollY).toBe(stopped)
})

it('resumes natural reading when touch momentum stays inside a tall section and snaps if it passes its end', () => {
  window.scrollY = 1800
  fireEvent.touchStart(root, { touches: [{ clientX: 34, clientY: 420 }] })
  window.scrollY = 1900
  fireEvent.touchEnd(root, { changedTouches: [{ clientX: 34, clientY: 320 }] })
  window.scrollY = 2130
  fireEvent.scroll(window)
  vi.advanceTimersByTime(45)
  expect(window.scrollY).toBe(2130)
  window.scrollY = 2380
  fireEvent.scroll(window)
  vi.runAllTimers()
  expect(window.scrollY).toBe(3000)
})

it('lets a swipe interrupt an unfinished turn without continuing to move under the finger', () => {
  fireEvent.wheel(root, { deltaY: 100 })
  vi.advanceTimersByTime(160)
  const y = window.scrollY
  fireEvent.touchStart(root, { touches: [{ clientX: 40, clientY: 320 }] })
  fireEvent.touchMove(root, { touches: [{ clientX: 40, clientY: 440 }] })
  vi.advanceTimersByTime(220)
  expect(window.scrollY).toBe(y)
  fireEvent.touchEnd(root, { changedTouches: [{ clientX: 40, clientY: 440 }] })
  vi.runAllTimers()
  expect(window.scrollY).toBe(0)
})

it('leaves long content and the footer scrollable and enters a tall chapter at its nearest edge', () => {
  window.scrollY = 1850
  expect(fireEvent.wheel(root, { deltaY: 100 })).toBe(true)
  expect(fireEvent.wheel(root, { deltaY: -100 })).toBe(true)
  window.scrollY = 2200
  fireEvent.wheel(root, { deltaY: 100 })
  vi.runAllTimers()
  expect(window.scrollY).toBe(3000)
  expect(fireEvent.wheel(root, { deltaY: 100 })).toBe(true)
  fireEvent.wheel(root, { deltaY: -100 })
  vi.runAllTimers()
  expect(window.scrollY).toBe(2200)
})

it.each([
  { distance: 65, duration: 430, target: 0 },
  { distance: 130, duration: 450, target: 800 },
  { distance: 70, duration: 80, target: 800 },
])(
  'settles a $distance px swipe over $duration ms at $target',
  ({ distance, duration, target }) => {
    fireEvent.touchStart(root, { touches: [{ clientX: 20, clientY: 420 }] })
    window.scrollY = distance
    vi.advanceTimersByTime(duration)
    fireEvent.touchEnd(root, {
      changedTouches: [{ clientX: 20, clientY: 420 - distance }],
    })
    vi.runAllTimers()
    expect(window.scrollY).toBe(target)
  }
)

it('does not capture zoom, horizontal gestures, overlays or nested scrolling', () => {
  const viewport = document.createElement('div')
  viewport.style.overflowY = 'auto'
  Object.defineProperties(viewport, {
    scrollHeight: { value: 200 },
    clientHeight: { value: 100 },
  })
  root.append(viewport)
  const menu = document.createElement('div')
  menu.setAttribute('role', 'menu')
  root.append(menu)
  expect(fireEvent.wheel(root, { ctrlKey: true, deltaY: 60 })).toBe(true)
  expect(fireEvent.wheel(root, { deltaX: 100, deltaY: 60 })).toBe(true)
  expect(fireEvent.wheel(viewport, { deltaY: 60 })).toBe(true)
  expect(fireEvent.wheel(menu, { deltaY: 60 })).toBe(true)
  vi.runAllTimers()
  expect(positions).toHaveLength(0)
})

it('honors explicit navigation and cancellation instead of completing the previous gesture', () => {
  fireEvent.wheel(root, { deltaY: 12 })
  gestures.goTo(3000)
  vi.runAllTimers()
  expect(window.scrollY).toBe(3000)
  gestures.goTo(0)
  vi.advanceTimersByTime(200)
  gestures.cancel()
  const y = window.scrollY
  vi.runAllTimers()
  expect(window.scrollY).toBe(y)
})

it.each(['PageDown', 'ArrowDown', ' '])(
  'navigates using %s outside interactive controls without moving the focus',
  (key) => {
    expect(fireEvent.keyDown(document.body, { key })).toBe(false)
    vi.runAllTimers()
    expect(window.scrollY).toBe(800)
    expect(document.activeElement).toBe(document.body)
    const up = key.replace('Down', 'Up')
    expect(fireEvent.keyDown(root, { key: up, shiftKey: key === ' ' })).toBe(
      false
    )
    vi.runAllTimers()
    expect(window.scrollY).toBe(0)
  }
)

it('stops at a tall chapter’s reading limits before turning using the keyboard', () => {
  window.scrollY = 1800
  fireEvent.keyDown(root, { key: 'PageDown' })
  vi.runAllTimers()
  expect(window.scrollY).toBe(2200)
  fireEvent.keyDown(root, { key: 'PageUp' })
  vi.runAllTimers()
  expect(window.scrollY).toBe(1600)
  fireEvent.keyDown(root, { key: 'PageUp' })
  vi.runAllTimers()
  expect(window.scrollY).toBe(800)
})

it.each(['a', 'button'] as const)(
  'snaps page and arrow keys with focus on a regular %s while leaving activation intact',
  (tag) => {
    const action = document.createElement(tag)
    if (action instanceof HTMLAnchorElement) action.href = '/docs'
    root.append(action)
    action.focus()
    expect(fireEvent.keyDown(action, { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(action, { key: 'PageDown' })).toBe(false)
    vi.runAllTimers()
    expect(window.scrollY).toBe(800)
    expect(fireEvent.keyDown(action, { key: 'ArrowUp' })).toBe(false)
    vi.runAllTimers()
    expect(window.scrollY).toBe(0)
    expect(action).toHaveFocus()
  }
)

it('leaves arrow navigation to the model selector and popup triggers', () => {
  const gallery = document.createElement('div')
  gallery.dataset.slot = 'toggle-group'
  const model = document.createElement('button')
  gallery.append(model)
  const trigger = document.createElement('button')
  trigger.setAttribute('aria-haspopup', 'menu')
  root.append(gallery, trigger)
  expect(fireEvent.keyDown(model, { key: 'ArrowDown' })).toBe(true)
  expect(fireEvent.keyDown(trigger, { key: 'ArrowDown' })).toBe(true)
  vi.runAllTimers()
  expect(positions).toHaveLength(0)
})

it('respects native Home and End, keyboard shortcuts, buttons and popup navigation', () => {
  const action = document.createElement('button')
  const menu = document.createElement('div')
  menu.setAttribute('role', 'menu')
  root.append(action, menu)
  expect(fireEvent.keyDown(action, { key: ' ' })).toBe(true)
  expect(fireEvent.keyDown(menu, { key: 'ArrowDown' })).toBe(true)
  expect(fireEvent.keyDown(root, { key: 'PageDown', ctrlKey: true })).toBe(true)
  expect(positions).toHaveLength(0)
  for (const key of ['End', 'Home']) {
    gestures.goTo(1600)
    vi.advanceTimersByTime(140)
    expect(fireEvent.keyDown(document.body, { key })).toBe(true)
    const y = window.scrollY
    vi.runAllTimers()
    expect(window.scrollY).toBe(y)
  }
})
