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
import { useEffect, useMemo, useState } from 'react'

import { useStatus } from '@/hooks/use-status'
import { getNotice } from '@/lib/api'
import {
  getAnnouncementKey,
  type NotificationEntry,
  type NotificationTab,
} from '@/lib/notification'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useNotificationStore } from '@/stores/notification-store'

export function useNotifications(page?: { tab: NotificationTab }) {
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<NotificationTab>('notice')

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
  const announcements = useMemo<NotificationEntry[]>(() => {
    if (!enabled || !Array.isArray(rawAnnouncements)) return []
    return rawAnnouncements.filter((item) => item && typeof item === 'object')
  }, [enabled, rawAnnouncements])
  // Render the full timeline without turning older entries into new alerts.
  const keys = useMemo(
    () => announcements.slice(0, 20).map(getAnnouncementKey),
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
    if (unreadEntries.length) store.markAnnouncementsRead(unreadEntries)
  }, [visible, loading, error, tab, notice, unreadEntries])

  return {
    notice,
    announcements,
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
