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
export type SemanticColor =
  | 'blue'
  | 'green'
  | 'cyan'
  | 'purple'
  | 'pink'
  | 'red'
  | 'orange'
  | 'amber'
  | 'yellow'
  | 'lime'
  | 'light-green'
  | 'teal'
  | 'light-blue'
  | 'indigo'
  | 'violet'
  | 'grey'
  | 'slate'

// Legacy color names are configuration/API values. Map them to categorical
// inks, not to success, warning or failure (a group name has no status).
const categoryInks: Record<SemanticColor, string> = {
  blue: '[--category-ink:var(--chart-1)]',
  green: '[--category-ink:var(--chart-3)]',
  cyan: '[--category-ink:var(--chart-8)]',
  purple: '[--category-ink:var(--chart-4)]',
  pink: '[--category-ink:var(--chart-7)]',
  red: '[--category-ink:var(--chart-2)]',
  orange: '[--category-ink:var(--chart-2)]',
  amber: '[--category-ink:var(--chart-10)]',
  yellow: '[--category-ink:var(--chart-5)]',
  lime: '[--category-ink:var(--chart-9)]',
  'light-green': '[--category-ink:var(--chart-3)]',
  teal: '[--category-ink:var(--chart-8)]',
  'light-blue': '[--category-ink:var(--chart-11)]',
  indigo: '[--category-ink:var(--chart-6)]',
  violet: '[--category-ink:var(--chart-12)]',
  grey: '[--category-ink:var(--chart-other)]',
  slate: '[--category-ink:var(--chart-other)]',
}

function categoryClasses(material: string): Record<SemanticColor, string> {
  return Object.fromEntries(
    Object.entries(categoryInks).map(([name, ink]) => [
      name,
      `${ink} ${material}`,
    ])
  ) as Record<SemanticColor, string>
}

export const colorToBgClass = categoryClasses('bg-category-swatch')
export const colorToTextClass = categoryClasses('text-category-ink')
export const avatarColorMap = categoryClasses(
  'bg-category-swatch/10 text-category-ink'
)

export function getAvatarColorClass(name: string): string {
  return avatarColorMap[stringToColor(name)]
}

export function getBgColorClass(color?: string): string {
  return color && Object.hasOwn(colorToBgClass, color)
    ? colorToBgClass[color as SemanticColor]
    : colorToBgClass.blue
}

export const chartSeriesTokens = Array.from(
  { length: 12 },
  (_, i) => `--chart-${i + 1}`
)

/**
 * Announcement status types
 */
export type AnnouncementType =
  | 'default'
  | 'ongoing'
  | 'success'
  | 'warning'
  | 'error'

/**
 * Announcement status color mapping
 */
export const ANNOUNCEMENT_TYPE_COLORS: Record<AnnouncementType, string> = {
  default: 'bg-neutral',
  ongoing: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  error: 'bg-destructive',
}

/**
 * Get announcement status color class
 */
export function getAnnouncementColorClass(type?: string): string {
  const validType = (type || 'default') as AnnouncementType
  return ANNOUNCEMENT_TYPE_COLORS[validType] || ANNOUNCEMENT_TYPE_COLORS.default
}

/**
 * Semantic colors for tags and badges
 */
const TAG_COLORS = [
  'amber',
  'blue',
  'cyan',
  'green',
  'grey',
  'indigo',
  'light-blue',
  'lime',
  'orange',
  'pink',
  'purple',
  'red',
  'teal',
  'violet',
  'yellow',
] as const

/**
 * Convert string to a stable semantic color
 * Used for model tags, group badges, user avatars, etc.
 * Same string always returns the same color
 *
 * @param str - Input string (model name, group name, username, etc.)
 * @returns Semantic color name from TAG_COLORS
 *
 * @example
 * stringToColor('gpt-4') // 'blue'
 * stringToColor('claude-3') // 'purple'
 * stringToColor('default') // 'green'
 */
export function stringToColor(str: string): SemanticColor {
  let sum = 0
  for (let i = 0; i < str.length; i++) {
    sum += str.charCodeAt(i)
  }
  const index = sum % TAG_COLORS.length
  return TAG_COLORS[index]
}
