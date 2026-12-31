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
import {
  useRouter,
  useRouterState,
  useSearch,
  type AnyRouter,
} from '@tanstack/react-router'
import z from 'zod'

declare module '@tanstack/react-router' {
  interface HistoryState {
    editorPageSource?: string
  }
}

export const editorSearch = z
  .union([z.literal('new'), z.number().int().positive()])
  .optional()
  .catch(undefined)

// Keep filters and the mounted list intact. Only a transition from this list
// owns a history entry. A direct link closes with replace instead of leaving.
export function useSearchPage<K extends string>(...fields: [K, ...K[]]) {
  const router = useRouter<AnyRouter>()
  const primary = fields[0]
  const historyKey = useRouterState({
    select: (state) => state.location.state.__TSR_key,
  })
  const listSearch = () => {
    const next = { ...router.state.location.search }
    for (const field of fields) Reflect.deleteProperty(next, field)
    return next
  }
  const openPage = (values: Partial<Record<K, string | number | boolean>>) => {
    const { state, search, pathname } = router.state.location
    const replace = Reflect.get(search, primary) != null
    void router.navigate({
      search: { ...listSearch(), ...values },
      state: {
        editorPageSource: replace
          ? state.editorPageSource
          : `${pathname}:${primary}`,
      },
      replace,
      resetScroll: false,
    })
  }
  const closePage = (options?: { ignoreBlocker?: boolean }) => {
    const { state, pathname, search } = router.state.location
    // Ignore late responses from a page the user has already left.
    if (
      historyKey !== state.__TSR_key ||
      Reflect.get(search, primary) == null
    ) {
      return
    }
    if (
      state.editorPageSource === `${pathname}:${primary}` &&
      router.history.canGoBack()
    ) {
      router.history.back(options)
      return
    }
    void router.navigate({
      search: listSearch(),
      replace: true,
      resetScroll: false,
      ignoreBlocker: options?.ignoreBlocker,
    })
  }
  return { openPage, closePage }
}

export function useEditorPage(field = 'editor') {
  const { openPage, closePage } = useSearchPage(field)
  const editor = useSearch({
    strict: false,
    select: (search) => editorSearch.parse(Reflect.get(search, field)),
  })
  return {
    editor,
    openEditor: (value: 'new' | number) => openPage({ [field]: value }),
    closeEditor: closePage,
  }
}
