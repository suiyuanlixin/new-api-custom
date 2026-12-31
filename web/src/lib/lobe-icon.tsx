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
/**
 * LobeHub Icon Loader
 * Dynamically load and render icons from @lobehub/icons
 *
 * Supports:
 * - Basic: "OpenAI", "OpenAI.Color"
 * - Chained properties: "OpenAI.Avatar.type={'platform'}"
 * - Size parameter: getLobeIcon("OpenAI", 20)
 */
import { toc } from '@lobehub/icons/es/toc'
import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
  type RefCallback,
} from 'react'

import sglangLogo from '@/assets/brand-icons/sglang.svg'
import { IconSub2api } from '@/assets/custom/icon-sub2api'
import { IconWan } from '@/assets/custom/icon-wan'
import wanLogo from '@/assets/custom/wan.png'
import { cn } from '@/lib/utils'

const CUSTOM_ICONS: Record<
  string,
  ComponentType<{ size?: number; ref?: RefCallback<Element> }>
> = {
  SGLang: ({ size = 20, ...props }) => (
    <img
      {...props}
      src={sglangLogo}
      alt=''
      aria-hidden='true'
      width={size}
      height={size}
      className='object-contain'
    />
  ),
  Sub2API: IconSub2api,
  Wan: IconWan,
}

// Local artwork has no catalog entry.
const CUSTOM_COLORS: Readonly<Record<string, string>> = {
  SGLang: '#d65816',
  Sub2API: '#1aabbd',
  Wan: '#6549e8',
}

// Neutral catalog swatches can still have multicolor artwork (e.g. Google).
function isNeutral(color: string): boolean {
  if (!color.startsWith('#')) return /^(black|white|gr[ae]y)$/i.test(color)
  const hex = color.slice(1)
  const rgb = hex.length <= 4 ? hex.replaceAll(/./g, '$&$&') : hex
  const channels = [0, 2, 4].map((i) =>
    Number.parseInt(rgb.slice(i, i + 2), 16)
  )
  return Math.max(...channels) - Math.min(...channels) < 16
}

const ICON_METADATA = new Map(
  toc.map((icon) => [icon.id, { ...icon, neutral: isNeutral(icon.color) }])
)
const ICON_VARIANTS = {
  Avatar: 'hasAvatar',
  Brand: 'hasBrand',
  BrandColor: 'hasBrandColor',
  Color: 'hasColor',
  Combine: 'hasCombine',
  Text: 'hasText',
  TextCn: 'hasTextCn',
  TextColor: 'hasTextColor',
} as const
const LAZY_ICONS = new Map<
  string,
  LazyExoticComponent<ComponentType<Record<string, unknown>>>
>()

// Expose the original paint to CSS once on mount. Switching themes then needs
// no DOM reads, and gradient references, masks and opacity stay intact.
function prepareProviderArtwork(root: Element | null): void {
  if (!root) return
  const layers = root.querySelectorAll<SVGElement>('[fill], [stroke], stop')
  const neutral: { node: SVGElement; paint: string; source: string }[] = []
  let hasHue = false
  for (const node of root instanceof SVGElement ? [root, ...layers] : layers) {
    if (node.closest('mask, clipPath')) continue
    for (const paint of ['fill', 'stroke', 'stop-color']) {
      // A gradient stop without a color defaults to black, even at partial opacity.
      const source =
        node.getAttribute(paint) ??
        (paint === 'stop-color' && node.localName === 'stop' ? '#000' : null)
      if (!source || /^(none|currentColor|transparent|url\()/i.test(source)) {
        continue
      }
      if (isNeutral(source)) {
        neutral.push({ node, paint, source })
        continue
      }
      hasHue = true
      node.style.setProperty('--provider-color', source)
      node.setAttribute('data-provider-hue', paint)
    }
  }

  if (!neutral.length) return
  const brand = ICON_METADATA.get(root.getAttribute('data-color-icon') ?? '')
  const white = /^(#fff(?:fff)?|white)$/i
  const hasDarkInk = neutral.some(({ source }) => !white.test(source))
  // A black brand with white lettering and a colored accent (e.g. Kimi)
  // needs theme ink on both surfaces. In a badge, keep the internal contrast.
  const whiteGlyph = !hasDarkInk && /^#0{3}(?:000)?$/.test(brand?.color ?? '')
  for (const { node, paint, source } of neutral) {
    let color = 'var(--provider-ink)'
    if (!hasHue && hasDarkInk && white.test(source)) {
      color = 'var(--card)'
    } else if (hasHue && !(whiteGlyph && paint === 'fill')) {
      color = `color-mix(in oklab, ${source} 76%, var(--provider-ink))`
    }
    node.style.setProperty(paint, color)
  }
}

function renderLobeIconFallback(
  name: string,
  size: number | string
): ReactNode {
  return (
    <div
      className='bg-muted text-muted-foreground flex items-center justify-center rounded-full text-xs font-medium'
      style={{ width: size, height: size }}
    >
      {name.charAt(0).toUpperCase() || '?'}
    </div>
  )
}

/**
 * Parse a property value from string to appropriate type
 * @param raw - Raw string value
 * @returns Parsed value (boolean, number, or string)
 */
function parseValue(raw: string | undefined | null): string | number | boolean {
  if (raw == null) return true

  let v = String(raw).trim()

  // Remove curly braces
  if (v.startsWith('{') && v.endsWith('}')) {
    v = v.slice(1, -1).trim()
  }

  // Remove quotes
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1)
  }

  // Boolean
  if (v === 'true') return true
  if (v === 'false') return false

  // Number
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v)

  // Return as string
  return v
}

// The marketplace prefers the original artwork. The picker and explicitly
// selected variants keep the distinction between Mono and Color.
export function getCatalogIcon(
  iconName: string | undefined | null,
  size = 20
): ReactNode {
  return getLobeIcon(iconName, size, 'catalog')
}

/**
 * Get LobeHub icon component by name
 * @param iconName - Icon name/description (e.g., "OpenAI", "OpenAI.Color", "Claude.Avatar")
 * @param size - Icon size (default: 20)
 * @param palette - Respect the selected variant, prefer full catalog artwork,
 * or let an illustration supply its own ink.
 * @returns Icon component or fallback
 *
 * @example
 * getLobeIcon("OpenAI", 24)
 * getLobeIcon("OpenAI.Color", 20)
 * getLobeIcon("Claude.Avatar.type={'platform'}", 32)
 */
export function getLobeIcon(
  iconName: string | undefined | null,
  size: number = 20,
  palette: 'provider' | 'catalog' | 'inherit' = 'provider'
): ReactNode {
  const trimmedName = typeof iconName === 'string' ? iconName.trim() : ''
  const fallback = renderLobeIconFallback(trimmedName, size)
  if (!trimmedName) return fallback

  const segments = trimmedName.split('.')
  const baseKey = segments[0] === 'ChatGPT' ? 'OpenAI' : segments[0]
  const hasVariant = /^[A-Z]/.test(segments[1] ?? '')
  const variantKey = (
    palette === 'catalog' && !hasVariant ? 'Color' : segments[1]
  ) as keyof typeof ICON_VARIANTS
  const usePalette = palette !== 'inherit'
  const CustomIcon = Object.hasOwn(CUSTOM_ICONS, baseKey)
    ? CUSTOM_ICONS[baseKey]
    : undefined
  if (CustomIcon) {
    if (usePalette && variantKey === 'Color') {
      return (
        <CustomIcon
          size={size}
          data-color-icon={baseKey}
          ref={prepareProviderArtwork}
        />
      )
    }
    const style = {
      '--provider-color': usePalette ? CUSTOM_COLORS[baseKey] : undefined,
      width: size,
      height: size,
    }
    if (baseKey === 'Sub2API') {
      return (
        <IconSub2api
          size={size}
          style={style}
          className='[&_g]:stroke-current'
          data-mono-icon={usePalette ? baseKey : undefined}
          data-provider-hue={usePalette || undefined}
          aria-hidden
        />
      )
    }
    const src = baseKey === 'Wan' ? wanLogo : sglangLogo
    return (
      <span
        data-mono-icon={usePalette ? baseKey : undefined}
        data-provider-hue={usePalette || undefined}
        aria-hidden
        className='inline-block shrink-0 bg-current'
        style={{
          ...style,
          mask: `url("${src}") center / contain no-repeat`,
        }}
      />
    )
  }

  const metadata = ICON_METADATA.get(baseKey)
  if (!metadata) return fallback

  const variantFlag = ICON_VARIANTS[variantKey]
  let variant: string =
    variantFlag && metadata.param[variantFlag] ? variantKey : 'Mono'
  // These published variants are not represented by the package's toc flags.
  if (
    (baseKey === 'Gemma' && segments[1] === 'Simple') ||
    (baseKey === 'LobeHub' && segments[1] === 'Morden')
  ) {
    variant = segments[1]
  }
  const propStartIndex = hasVariant ? 2 : 1
  if (!usePalette) variant = 'Mono'
  const cacheKey = `${baseKey}.${variant}`
  let IconComponent = LAZY_ICONS.get(cacheKey)
  if (!IconComponent) {
    // Load the selected SVG variant, avoiding the brand index's Avatar/UI dependencies.
    // Rspack applies webpackInclude before normalizing Windows path separators.
    IconComponent = lazy(() =>
      import(
        /* webpackInclude: /[\\/]components[\\/](Mono|Avatar|Brand|BrandColor|Color|Combine|Text|TextCn|TextColor|Simple|Morden)\.js$/ */
        `@lobehub/icons/es/${baseKey}/components/${variant}.js`
      ).catch(() => ({
        default: (props: Record<string, unknown>) =>
          renderLobeIconFallback(
            baseKey,
            typeof props.size === 'number' || typeof props.size === 'string'
              ? props.size
              : 20
          ),
      }))
    )
    LAZY_ICONS.set(cacheKey, IconComponent)
  }

  // Parse chained properties (e.g., "type={'platform'}", "shape='square'")
  const props: Record<string, unknown> = {}

  for (let i = propStartIndex; i < segments.length; i++) {
    const seg = segments[i]
    if (!seg) continue

    const eqIdx = seg.indexOf('=')
    if (eqIdx === -1) {
      props[seg.trim()] = true
      continue
    }

    const key = seg.slice(0, eqIdx).trim()
    const valRaw = seg.slice(eqIdx + 1).trim()
    props[key] = parseValue(valRaw)
  }

  // Set size if not explicitly specified in the string
  if (props.size == null && size != null) {
    props.size = size
  }

  // Resolve variants before applying color. Some providers have no Color export.
  if (variant === 'Avatar') {
    // Tone the avatar as one image so its foreground and backplate stay paired.
    props['data-color-icon'] = baseKey
    props['data-icon-avatar'] = true
  } else if (variant.endsWith('Color') || variant === 'Combine') {
    props['data-color-icon'] = baseKey
    props.ref = prepareProviderArtwork
  } else {
    delete props.fill
    delete props.color
    delete props.stroke
    delete props.style
    let colorClass = 'text-inherit'
    if (usePalette) {
      props['data-mono-icon'] = baseKey
      colorClass = 'text-[color:var(--provider-ink)]'
      if (!metadata.neutral) {
        props['data-provider-hue'] = true
        props.style = { '--provider-color': metadata.color }
        colorClass = 'text-[color:var(--provider-color)]'
      }
    }
    props.className = cn(
      typeof props.className === 'string' && props.className,
      colorClass
    )
  }

  return (
    <Suspense
      fallback={renderLobeIconFallback(
        baseKey,
        typeof props.size === 'number' || typeof props.size === 'string'
          ? props.size
          : size
      )}
    >
      <IconComponent {...props} />
    </Suspense>
  )
}

// The selector uses the same installed icon registry as the renderer.
export function getLobeIconNames(): string[] {
  const names = toc.flatMap((icon) =>
    icon.param.hasColor ? [icon.id, `${icon.id}.Color`] : [icon.id]
  )
  return [
    ...new Set([
      ...names,
      ...Object.keys(CUSTOM_ICONS).flatMap((key) => [key, `${key}.Color`]),
    ]),
  ].sort()
}
