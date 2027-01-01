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
import { cubicBezier, spring } from 'motion'

export type ChapterBounds = { top: number; bottom: number }
type Layout = { sections: ChapterBounds[]; height: number }
type Turn = { from: number; to: number }
const wheelStep = 24
const swipeThreshold = 0.12
const turnEase = cubicBezier(0.28, 0, 0.48, 1)
const returnEase = cubicBezier(0.26, 0, 0.74, 1)
const keyDirections: Record<string, number> = {
  ArrowUp: -1,
  ArrowDown: 1,
  PageUp: -1,
  PageDown: 1,
  ' ': 1,
}

// Each transition spans the previous chapter's last viewport and the next
// chapter's first. Space between transitions is ordinary reading space.
function adjacentTurn(
  { sections, height }: Layout,
  y: number,
  direction: number
): Turn | undefined {
  if (height <= 0) return
  for (let i = 1; i < sections.length; i++) {
    const index = direction > 0 ? i : sections.length - i
    const previous = sections[index - 1]
    const start = Math.max(previous.top, previous.bottom - height)
    const end = sections[index].top
    if (direction > 0 && y < end - 1) return { from: start, to: end }
    if (direction < 0 && y > start + 1) return { from: end, to: start }
  }
}

export function observeChapterGestures(
  root: HTMLElement,
  getLayout: () => Layout
) {
  const controller = new AbortController()
  const { signal } = controller
  let frame = 0
  let destination = 0
  let idle = 0
  let wheelDirection = 0
  let wheelTime = 0
  let drag: (Turn & { y: number }) | undefined
  let touch: { x: number; y: number; scroll: number; time: number } | undefined
  let momentum: Turn | undefined

  function accepts(target: EventTarget | null) {
    if (
      !(target instanceof Element) ||
      document.body.hasAttribute('data-scroll-locked')
    ) {
      return false
    }
    if (target === document.body || target === document.documentElement) {
      return true
    }
    if (
      !root.contains(target) &&
      !target.closest('.home-main,.home-footer,.home-header') &&
      !root.closest('#root')?.contains(target)
    ) {
      return false
    }
    if (
      target.closest(
        '[role=menu],[role=dialog],[role=listbox],input,select,textarea,[contenteditable]'
      )
    ) {
      return false
    }
    for (
      let node: Element | null = target;
      node && node !== root && node !== document.body;
      node = node.parentElement
    ) {
      if (
        node.scrollHeight > node.clientHeight &&
        /auto|scroll/.test(getComputedStyle(node).overflowY)
      ) {
        return false
      }
    }
    return true
  }

  function cancel() {
    cancelAnimationFrame(frame)
    window.clearTimeout(idle)
    frame = 0
    wheelDirection = 0
    touch = undefined
    drag = undefined
    momentum = undefined
  }

  function goTo(targetY: number) {
    cancel()
    const start = window.scrollY
    const distance = targetY - start
    if (!distance) return
    destination = targetY
    const { height, sections } = getLayout()
    const screens = Math.abs(distance) / height
    const firstEnd = sections[1]?.top ?? height
    const lastTop = sections.at(-1)?.top ?? 0
    const low = Math.min(start, targetY)
    const high = Math.max(start, targetY)
    const closing = high > lastTop - height + 1 && low < lastTop - 1
    const opening = low < firstEnd - 1 && high > firstEnd - height + 1
    const portion = Math.min(1, Math.max(0.35, Math.sqrt(screens)))
    let duration = 640 * portion
    let ease = turnEase
    if (targetY === 0 && start > firstEnd + 1) {
      // One uninterrupted reverse pass. A one-screen spring would race
      // through the middle chapters and spend most of its time on the first.
      duration = Math.min(3000, 500 * screens)
      ease = returnEase
    } else if (opening || closing) {
      duration = (closing ? 900 : 680) * portion
    } else {
      const curve = spring({
        keyframes: [0, 1],
        stiffness: 460,
        damping: 39,
        mass: 0.85,
      })
      const range = 290
      const end = curve.next(range).value
      ease = (t) => curve.next(range * t).value / end
    }
    const began = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - began) / duration))
      const progress = ease(t)
      window.scrollTo({
        top: start + distance * progress,
        behavior: 'instant',
      })
      frame = t < 1 ? requestAnimationFrame(tick) : 0
    }
    frame = requestAnimationFrame(tick)
  }

  function finishWheel(turn: Turn, y: number, time: number) {
    const direction = Math.sign(turn.to - turn.from)
    const advance = (y - turn.from) * direction >= wheelStep
    goTo(advance ? turn.to : turn.from)
    if (advance) {
      wheelDirection = direction
      wheelTime = time
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    const { key, target } = event
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      (event.shiftKey && key !== ' ') ||
      !(target instanceof Element) ||
      (key === ' ' && target.closest('button,[role=button]')) ||
      target.closest(
        'summary,[role=tab],[role=slider],[role=combobox],[role=radio],[aria-haspopup],[data-slot=toggle-group]'
      )
    ) {
      return
    }
    if (key === 'Home' || key === 'End') {
      if (accepts(target)) cancel()
      return
    }
    const direction = event.shiftKey ? -1 : keyDirections[key]
    if (!direction || !accepts(target)) return
    const y = window.scrollY
    const layout = getLayout()
    const turn = adjacentTurn(layout, y, direction)
    if (!turn) {
      cancel()
      return
    }
    event.preventDefault()
    if (event.repeat && frame) return
    const remaining = (turn.from - y) * direction
    const step = key.startsWith('Arrow') ? 40 : layout.height * 0.85
    goTo(remaining > 1 ? y + direction * Math.min(step, remaining) : turn.to)
  }

  function onWheel(event: WheelEvent) {
    if (
      event.defaultPrevented ||
      !event.cancelable ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
      !accepts(event.target)
    ) {
      return
    }
    const layout = getLayout()
    let delta = event.deltaY
    if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) delta *= wheelStep
    if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) delta *= layout.height
    const direction = Math.sign(delta)
    const now = performance.now()
    // Inertia can outlive the animation. Only a new burst or reversal can move on.
    if (direction === wheelDirection && (frame || now - wheelTime < 140)) {
      event.preventDefault()
      wheelTime = now
      return
    }

    const y = window.scrollY
    if (!drag) {
      const turn = adjacentTurn(layout, y, direction)
      if (!turn || (turn.from - y) * direction > Math.abs(delta)) {
        cancel()
        return
      }
      if (Math.abs(delta) >= wheelStep) {
        event.preventDefault()
        finishWheel(turn, y + delta, now)
        return
      }
      cancel()
      drag = { ...turn, y }
    }
    // Small pixel deltas follow the fingers until the gesture stops.
    event.preventDefault()
    const current = drag
    const { from, to } = current
    current.y = Math.max(
      Math.min(from, to),
      Math.min(Math.max(from, to), current.y + delta)
    )
    window.scrollTo({ top: current.y, behavior: 'instant' })
    window.clearTimeout(idle)
    idle = window.setTimeout(() => finishWheel(current, current.y, now), 120)
  }

  function onTouchStart(event: TouchEvent) {
    if (momentum) cancel()
    touch = undefined
    if (event.touches.length !== 1 || !accepts(event.target)) return
    const finger = event.touches[0]
    touch = {
      x: finger.clientX,
      y: finger.clientY,
      scroll: window.scrollY,
      time: performance.now(),
    }
  }

  function onTouchMove(event: TouchEvent) {
    if (!touch || (!frame && !drag)) return
    const finger = event.touches[0]
    if (
      Math.abs(finger.clientY - touch.y) <=
      Math.max(5, Math.abs(finger.clientX - touch.x))
    ) {
      return
    }
    const start = touch
    cancel()
    touch = start
  }

  // On a tall page, native momentum may carry the reader past the page
  // boundary even when the finger lifted well before reaching it.
  function onScroll() {
    if (!momentum) return
    const { from, to } = momentum
    const distance = (window.scrollY - from) * Math.sign(to - from)
    window.clearTimeout(idle)
    if (distance >= getLayout().height * swipeThreshold) {
      goTo(to)
      return
    }
    idle = window.setTimeout(() => {
      momentum = undefined
      if (distance > 0) goTo(from)
    }, 120)
  }

  function onTouchEnd(event: TouchEvent) {
    const start = touch
    touch = undefined
    if (!start || event.defaultPrevented) return
    const finger = event.changedTouches[0]
    const delta = start.y - finger.clientY
    if (Math.abs(delta) <= Math.max(5, Math.abs(start.x - finger.clientX))) {
      return
    }
    const layout = getLayout()
    const direction = Math.sign(delta)
    const turn = adjacentTurn(layout, start.scroll, direction)
    if (!turn) return
    const elapsed = Math.max(1, performance.now() - start.time)
    const distance =
      Math.abs(delta) - Math.max(0, (turn.from - start.scroll) * direction)
    if (distance <= 0) {
      momentum = turn
      onScroll()
      return
    }
    const flick = distance >= wheelStep && Math.abs(delta) / elapsed > 0.5
    goTo(
      distance >= layout.height * swipeThreshold || flick ? turn.to : turn.from
    )
  }

  document.addEventListener('keydown', onKeyDown, { signal })
  document.addEventListener('wheel', onWheel, { passive: false, signal })
  const passive = { passive: true, signal }
  document.addEventListener('touchstart', onTouchStart, passive)
  document.addEventListener('touchmove', onTouchMove, passive)
  document.addEventListener('touchend', onTouchEnd, passive)
  document.addEventListener('touchcancel', cancel, passive)
  window.addEventListener('scroll', onScroll, passive)
  return {
    goTo,
    cancel,
    get destination() {
      return frame ? destination : undefined
    },
    destroy: () => {
      cancel()
      controller.abort()
    },
  }
}
