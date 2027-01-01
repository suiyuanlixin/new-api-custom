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

export const namedDotColors = {
  blue: 'bg-chart-1',
  green: 'bg-success',
  cyan: 'bg-chart-2',
  purple: 'bg-chart-3',
  pink: 'bg-chart-5',
  red: 'bg-destructive',
  amber: 'bg-warning',
  'light-green': 'bg-success/80',
  'light-blue': 'bg-info',
  grey: 'bg-neutral',
} as const

// The route picker offers separate swatches for shades grouped by status badges.
export const colorToBgClass: Record<SemanticColor, string> = {
  ...namedDotColors,
  orange: 'bg-chart-4',
  yellow: 'bg-[color-mix(in_oklab,var(--warning)_75%,var(--color-yellow-400))]',
  lime: 'bg-[color-mix(in_oklab,var(--success)_55%,var(--chart-4))]',
  teal: 'bg-[color-mix(in_oklab,var(--chart-2)_50%,var(--success))]',
  indigo: 'bg-[color-mix(in_oklab,var(--chart-1)_50%,var(--chart-3))]',
  violet: 'bg-label-violet',
  slate: 'bg-neutral',
}

export function getBgColorClass(color?: string): string {
  if (!color || !Object.hasOwn(colorToBgClass, color)) {
    return colorToBgClass.blue
  }
  return colorToBgClass[color as SemanticColor]
}

// The first five entries mirror the default CSS chart tokens until the
// active preset resolves. The rest distinguish larger data sets.
export const CHART_COLORS = [
  '#46668f',
  '#487b8b',
  '#84779b',
  '#a07955',
  '#a16679',
  '#718466',
  '#678ba6',
  '#ae7763',
  '#907fa1',
  '#978448',
  '#4b7275',
  '#935e70',
  '#657998',
  '#96775e',
  '#628e80',
  '#7a6788',
  '#a87f59',
  '#7b895c',
  '#697d85',
  '#8f635a',
] as const

export const DARK_CHART_COLORS = [
  '#a1bbda',
  '#8cb7c2',
  '#aca6c0',
  '#c0a381',
  '#c59ba7',
  '#94b48a',
  '#779fb9',
  '#cd988a',
  '#988db1',
  '#c5b57b',
  '#73a8a5',
  '#b78496',
  '#859dbe',
  '#bb9270',
  '#93bcab',
  '#b597b5',
  '#d1b599',
  '#a8b282',
  '#94a5b1',
  '#bd8275',
] as const

export function getChartColor(
  index: number,
  palette?: readonly string[]
): string {
  const colors = palette?.length ? palette : CHART_COLORS
  return colors[index % colors.length] ?? CHART_COLORS[0]
}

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
 * Used for model tags and group badges.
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
