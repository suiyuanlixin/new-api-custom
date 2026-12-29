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
import { useRouter } from '@tanstack/react-router'
import { useLayoutEffect, type RefObject } from 'react'

import { useMediaQuery } from '@/hooks/use-media-query'

// Public routes remount their header. Remember only the destination, never
// the previous DOM or its coordinates, so scrolling and resizing are safe.
const previousDestinations = new WeakMap<object, string>()

export function useNavigationMotion(
  ref: RefObject<HTMLElement | null>,
  surface: 'header' | 'sidebar',
  destination: string | undefined
): void {
  const router = useRouter()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')

  useLayoutEffect(() => {
    const container = ref.current
    if (!container) return

    const scope = surface === 'header' ? router : container
    const previous = previousDestinations.get(scope)
    const selected =
      destination && !reduced
        ? container.querySelector<HTMLElement>('[data-active]')
        : null
    // Clear the old marker only when selection changes. A Strict Mode
    // effect replay on the same target must not cancel its entrance.
    const marked = container.querySelector<HTMLElement>('[data-nav-from]')
    if (marked && marked !== selected) delete marked.dataset.navFrom
    const href = selected?.getAttribute('href')
    if (!selected || !href) {
      previousDestinations.delete(scope)
      return
    }

    previousDestinations.set(scope, href)
    if (!previous || previous === href) return

    const origin = [...container.querySelectorAll('a[href]')].find(
      (item) => item.getAttribute('href') === previous
    )
    if (!origin) return
    const following =
      origin.compareDocumentPosition(selected) &
      Node.DOCUMENT_POSITION_FOLLOWING
    selected.dataset.navFrom = following ? 'start' : 'end'
  }, [destination, reduced, ref, router, surface])
}
