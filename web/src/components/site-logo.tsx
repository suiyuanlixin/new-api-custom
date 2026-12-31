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
import { DEFAULT_LOGO } from '@/lib/constants'
import { cn } from '@/lib/utils'

interface SiteLogoProps {
  src: string
  alt: string
  size?: 'wordmark' | 'masthead'
  className?: string
}

/** Preserve the artwork's aspect ratio at the chosen brand height. */
export function SiteLogo({
  src,
  alt,
  size = 'wordmark',
  className,
}: SiteLogoProps) {
  const builtIn =
    src === DEFAULT_LOGO || src === '/logo.png' || src === '/or-logo.svg'
  let dimensions = 'h-wordmark w-auto max-w-[4em]'
  if (size === 'masthead') {
    // Keep the public header's width cap even beside smaller auth page text.
    dimensions = builtIn ? 'size-7' : 'h-masthead-icon w-auto max-w-[5rem]'
  }

  if (builtIn) {
    return (
      <span
        data-site-mark=''
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={!alt || undefined}
        className={cn('block aspect-square shrink-0', dimensions, className)}
        style={{ maskImage: `url("${DEFAULT_LOGO}")` }}
      />
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      className={cn(
        'block shrink-0 object-contain scheme-light dark:scheme-dark',
        dimensions,
        className
      )}
    />
  )
}
