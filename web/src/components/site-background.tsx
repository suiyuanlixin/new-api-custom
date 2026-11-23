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
import { useEffect, useRef } from 'react'

import { mountGlyphTide } from '@/lib/glyph-tide'

export function SiteBackground() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const tide = mountGlyphTide(ref.current, {
      eventTarget: document.body,
      windSpeed: 112,
      gustSize: 120,
      peak: 0.32,
      flick: 1,
      friction: 1,
      rest: 0,
    })
    return () => tide.destroy()
  }, [])

  return <div ref={ref} aria-hidden='true' className='site-background' />
}
