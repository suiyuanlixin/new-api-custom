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
import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'

import { useStatus } from '@/hooks/use-status'
import { getNotice } from '@/lib/api'
import {
  announcementReturn,
  getAnnouncementKey,
  type NotificationEntry,
  type NotificationTab,
} from '@/lib/notification'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useNotificationStore } from '@/stores/notification-store'

export function useNotifications(page?: {
  tab: NotificationTab
  item?: string
}) {
  const router = useRouter({ warn: false })
  const [popoverOpen, setPopoverOpen] = useState(() => {
    if (page || !router) return false
    const last = announcementReturn.get(router.history)
    return (
      last?.source === 'popover' &&
      last.key === router.history.location.state.__TSR_key
    )
  })
  const [activeTab, setActiveTab] = useState<NotificationTab>(
    popoverOpen ? 'announcements' : 'notice'
  )

  const {
    data: noticeResponse,
    isLoading: noticeLoading,
    isError: noticeError,
    refetch: refetchNotice,
  } = useQuery({
    queryKey: ['notice'],
    queryFn: async () => requireServerSuccess(await getNotice()),
    staleTime: 1000 * 60 * 5,
  })
  const { status, loading: statusLoading, error: statusError } = useStatus()
  const notice = noticeResponse?.success
    ? (noticeResponse.data || '').trim()
    : ''
  const rawAnnouncements = status?.announcements
  const enabled = status?.announcements_enabled !== false
  const entries = useMemo<NotificationEntry[]>(() => {
    if (!enabled || !Array.isArray(rawAnnouncements)) return []
    return rawAnnouncements.filter((item) => item && typeof item === 'object')
  }, [enabled, rawAnnouncements])
  const announcements = useMemo(() => entries.slice(0, 20), [entries])
  const activeAnnouncement = page?.item
    ? entries.find((item) => getAnnouncementKey(item) === page.item)
    : undefined
  const keys = useMemo(
    () => announcements.map(getAnnouncementKey),
    [announcements]
  )

  const lastReadNotice = useNotificationStore((s) => s.lastReadNotice)
  const readKeys = useNotificationStore((s) => s.readAnnouncementKeys)
  const unreadNoticeCount = notice && notice !== lastReadNotice ? 1 : 0
  const unreadEntries = useMemo(() => {
    const read = new Set(readKeys)
    return keys.filter((key) => !read.has(key))
  }, [keys, readKeys])

  const tab = page?.tab ?? activeTab
  const visible = !!page || popoverOpen
  const loading = tab === 'notice' ? noticeLoading : statusLoading
  const error = tab === 'notice' ? noticeError : !!statusError
  useEffect(() => {
    if (!visible || loading || error) return
    const store = useNotificationStore.getState()
    if (tab === 'notice') {
      if (notice && store.lastReadNotice !== notice) {
        store.markNoticeRead(notice)
      }
      return
    }
    if (page?.item) {
      if (activeAnnouncement && !store.isAnnouncementRead(page.item)) {
        store.markAnnouncementsRead([page.item])
      }
      return
    }
    if (unreadEntries.length) store.markAnnouncementsRead(unreadEntries)
  }, [
    visible,
    loading,
    error,
    tab,
    notice,
    page?.item,
    activeAnnouncement,
    unreadEntries,
  ])

  return {
    notice,
    announcements,
    activeAnnouncement,
    loading,
    error,
    unreadCount: unreadNoticeCount + unreadEntries.length,
    unreadNoticeCount,
    unreadAnnouncementsCount: unreadEntries.length,
    popoverOpen,
    setPopoverOpen,
    activeTab: tab,
    setActiveTab,
    openPopover: (next?: NotificationTab) => {
      if (next) setActiveTab(next)
      setPopoverOpen(true)
    },
    closePopover: () => setPopoverOpen(false),
    refetchNotice,
  }
}
