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
import { useRouter, type RegisteredRouter } from '@tanstack/react-router'
import type { SortingState } from '@tanstack/react-table'
import { useCallback, useLayoutEffect, useState } from 'react'

import { useAuthStore } from '@/stores/auth-store'

declare module '@tanstack/react-router' {
  interface HistoryState {
    fromChannelList?: boolean
  }
}

type ChannelListView = {
  channelId?: number
  sorting: SortingState
  sensitiveVisible: boolean
}

// The existing history entry owns pagination and filters. Only presentation
// state survives the editor in memory, never channel objects or form values.
const listViews = new WeakMap<
  RegisteredRouter,
  ChannelListView & {
    key?: string
    viewer?: number
    top: number
    left: number
  }
>()

const tableSelector = '[data-channel-list] [data-slot="table-container"]'

function useReturnView(router: RegisteredRouter) {
  // Only restore a snapshot when mounting the list again. A pending editor
  // transition may rerender the old list before the route change completes.
  const [view] = useState(() => {
    const snapshot = listViews.get(router)
    if (
      !snapshot ||
      snapshot.viewer !== useAuthStore.getState().auth.user?.id ||
      snapshot.key !== router.state.location.state.__TSR_key
    ) {
      return
    }
    return snapshot
  })
  return view
}

export function useChannelEditorNavigation() {
  const router = useRouter({ warn: false })
  const previous = useReturnView(router)
  const openEditor = useCallback(
    (view: ChannelListView) => {
      listViews.set(router, {
        ...view,
        viewer: useAuthStore.getState().auth.user?.id,
        key: router.state.location.state.__TSR_key,
        top: window.scrollY,
        left:
          document.querySelector<HTMLElement>(tableSelector)?.scrollLeft ?? 0,
      })
      const state = { fromChannelList: true }
      if (view.channelId == null) {
        void router.navigate({ to: '/channels/new', state })
        return
      }
      void router.navigate({
        to: '/channels/$channelId/edit',
        params: { channelId: String(view.channelId) },
        state,
      })
    },
    [router]
  )

  return { openEditor, previous }
}

export function useRestoreChannelList(ready: boolean) {
  const router = useRouter()
  const previous = useReturnView(router)
  useLayoutEffect(() => {
    if (!ready || !previous || listViews.get(router) !== previous) return
    const frame = requestAnimationFrame(() => {
      listViews.delete(router)
      window.scrollTo({ top: previous.top, behavior: 'instant' })
      const table = document.querySelector<HTMLElement>(tableSelector)
      if (table) table.scrollLeft = previous.left
      const target =
        previous.channelId == null
          ? '[data-channel-create]'
          : `[data-sortable-id="channel:${previous.channelId}"] [data-channel-edit]`
      const trigger =
        document.querySelector<HTMLElement>(target) ??
        document.querySelector<HTMLElement>('[data-channel-create]')
      trigger?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [previous, ready, router])
}
