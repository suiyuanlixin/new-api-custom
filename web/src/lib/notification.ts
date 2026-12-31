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
import type { RouterHistory } from '@tanstack/react-router'

export type NotificationTab = 'notice' | 'announcements'

export type NotificationEntry = {
  id?: number | string
  type?: string
  content?: string
  extra?: string
  publishDate?: string | Date
  title?: string
  link?: string
}

// Keep old read receipts valid for entries that have no server-assigned id.
export function getAnnouncementKey(item: NotificationEntry): string {
  if (item.id != null) return `id:${item.id}`
  const fingerprint = JSON.stringify({
    publishDate: item.publishDate || '',
    content: item.content?.trim() || '',
    extra: item.extra?.trim() || '',
    type: item.type || '',
    title: item.title?.trim() || '',
    link: item.link?.trim() || '',
  })
  let hash = 0
  for (let i = 0; i < fingerprint.length; i += 1) {
    hash = (hash << 5) - hash + fingerprint.charCodeAt(i)
    hash |= 0
  }
  return `hash:${hash.toString(36)}`
}

export function announcementTone(type?: string): string {
  switch (type) {
    case 'success':
      return 'bg-tone-green'
    case 'warning':
      return 'bg-tone-orange'
    case 'error':
      return 'bg-tone-red'
    case 'ongoing':
      return 'bg-tone-blue'
    default:
      return 'bg-muted'
  }
}

// Keep just one return position per router. No announcement content is persisted.
export type AnnouncementSource = 'overview' | 'popover' | 'page'
export const announcementReturn = new WeakMap<
  RouterHistory,
  {
    key?: string
    source: AnnouncementSource
    item: string
    offset: number
    pageY: number
  }
>()
