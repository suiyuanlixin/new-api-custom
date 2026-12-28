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
import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { useTableUrlState, type NavigateFn } from '../use-table-url-state'

it('preserves the results scroll position when committing a page change to the URL', () => {
  const navigate = vi.fn<NavigateFn>()
  const { result } = renderHook(() =>
    useTableUrlState({ search: { page: 1, pageSize: 20 }, navigate })
  )
  act(() =>
    result.current.onPaginationChange((current) => ({
      ...current,
      pageIndex: 1,
    }))
  )
  const change = navigate.mock.calls[0][0]
  expect(change.resetScroll).toBe(false)
  expect(
    typeof change.search === 'function' && change.search({ filter: 'project' })
  ).toMatchObject({ page: 2, filter: 'project' })
})
