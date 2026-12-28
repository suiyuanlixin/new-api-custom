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
// Keep the 16px surface around a 12px option with 4px padding at every width.
// Shared geometry for Base UI popups. The owning primitive still controls
// the portal, collision handling and whether the popup or its list scrolls.
export const popupSurface =
  'bg-popover text-popover-foreground rounded-tile max-md:rounded-xl max-w-(--available-width) max-h-(--available-height) shadow-md outline-none dark:shadow-lg dark:shadow-black/30'

export const popupAnimation =
  'origin-(--transform-origin) duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:animate-none'

// Put spacing on the list, including nested groups, so neither end gains
// an extra margin and hovering never shifts the hit targets.
export const popupList = 'grid grid-cols-1 content-start gap-1'

export const popupItem =
  "relative flex min-h-9 min-w-0 cursor-default items-center gap-2 rounded-control px-2 py-1.5 text-sm wrap-anywhere outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-highlighted:bg-accent data-highlighted:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

export const popupChoice =
  'pr-8 data-checked:bg-accent data-checked:text-accent-foreground aria-selected:bg-accent aria-selected:text-accent-foreground'

export const popupOffset = 6
