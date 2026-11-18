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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import { TooltipProvider } from '@/components/ui/tooltip'
import { api } from '@/lib/api'

import { RawdataUsers } from '../rawdata-users'

const fixtures = [
  {
    id: 43,
    username: 'alice',
    display_name: 'Alice',
    group: 'vip',
    allow_data_collection: true,
  },
  {
    id: 42,
    username: 'bob',
    display_name: '',
    group: 'default',
    allow_data_collection: false,
  },
]

function renderUsers() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <TooltipProvider>
        <RawdataUsers />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

test('shows both collection states and user identities without editable controls', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { items: fixtures, total: 2 } },
  })
  renderUsers()
  const table = await screen.findByRole('table', {
    name: 'User collection status',
  })
  const enabled = within(table).getByRole('row', { name: /43.*Alice/ })
  expect(within(enabled).getByText('alice')).toBeVisible()
  expect(within(enabled).getByText('Group: vip')).toBeVisible()
  expect(within(enabled).getByText('Collection enabled')).toBeVisible()
  const disabled = within(table).getByRole('row', { name: /42.*bob/ })
  expect(within(disabled).getByText('Collection disabled')).toBeVisible()
  expect(within(table).queryByRole('switch')).not.toBeInTheDocument()
  expect(within(table).queryByRole('checkbox')).not.toBeInTheDocument()
  expect(within(table).getAllByRole('button')).toHaveLength(3)
  expect(screen.queryByText('Actions')).not.toBeInTheDocument()
})

test('loads later users from the server and resets pagination when searching or clearing a search', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get').mockImplementation(async (_url, config) => {
    const params = config?.params as { keyword: string; p: number }
    const items =
      params.keyword || params.p === 2 ? [fixtures[1]] : [fixtures[0]]
    return {
      data: { success: true, data: { items, total: params.keyword ? 1 : 21 } },
    }
  })
  renderUsers()
  await screen.findByText('Alice')
  await user.click(screen.getByRole('button', { name: 'Go to next page' }))
  await screen.findByText('bob')
  expect(api.get).toHaveBeenLastCalledWith(
    '/api/option/rawdata/users',
    expect.objectContaining({ params: { keyword: '', p: 2, page_size: 20 } })
  )
  fireEvent.change(
    screen.getByPlaceholderText('Search by user ID, username or display name'),
    { target: { value: '42' } }
  )
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/option/rawdata/users',
      expect.objectContaining({
        params: { keyword: '42', p: 1, page_size: 20 },
      })
    )
  )
  await screen.findByText('bob')
  expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Reset' }))
  await screen.findByText('Alice')
  expect(
    screen.getByPlaceholderText('Search by user ID, username or display name')
  ).toHaveValue('')
  expect(api.get).toHaveBeenLastCalledWith(
    '/api/option/rawdata/users',
    expect.objectContaining({ params: { keyword: '', p: 1, page_size: 20 } })
  )
})

test('refresh shows a changed user preference without sending a mutation', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({
      data: { success: true, data: { items: [fixtures[1]], total: 1 } },
    })
    .mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          items: [{ ...fixtures[1], allow_data_collection: true }],
          total: 1,
        },
      },
    })
  const put = vi.spyOn(api, 'put')
  const post = vi.spyOn(api, 'post')
  const remove = vi.spyOn(api, 'delete')
  renderUsers()
  await screen.findByText('Collection disabled')
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByText('Collection enabled')
  expect(screen.queryByText('Collection disabled')).not.toBeInTheDocument()
  expect(put).not.toHaveBeenCalled()
  expect(post).not.toHaveBeenCalled()
  expect(remove).not.toHaveBeenCalled()
})

test('empty searches show an empty state with disabled pagination', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { items: [], total: 0 } },
  })
  renderUsers()
  expect(await screen.findByText('No users found')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled()
  expect(
    screen.getByRole('button', { name: 'Go to previous page' })
  ).toBeDisabled()
})

test('failed requests show a retry action and recover to the latest list', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: { success: false, message: 'List failed' } })
    .mockResolvedValueOnce({
      data: { success: true, data: { items: fixtures, total: 2 } },
    })
  renderUsers()
  expect(
    await screen.findByText('Failed to load user collection status')
  ).toBeVisible()
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(await screen.findByText('Alice')).toBeVisible()
  expect(
    screen.queryByText('Failed to load user collection status')
  ).not.toBeInTheDocument()
})

test('long names stay in a fixed-width table and can be focused to reveal their full text', async () => {
  const displayName =
    'A very long display name that would otherwise expand the table'
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        items: [{ ...fixtures[0], display_name: displayName }],
        total: 1,
      },
    },
  })
  renderUsers()
  expect(
    await screen.findByRole('table', { name: 'User collection status' })
  ).toHaveClass('table-fixed')
  const name = screen.getByText(displayName)
  expect(name.closest('[tabindex="0"]')).not.toBeNull()
  expect(name).toHaveClass('truncate')
})

test('sorting collection status requests server-wide order and returns to the first page', async () => {
  const user = userEvent.setup()
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: { items: fixtures, total: 21 } },
  })
  renderUsers()
  await screen.findByText('Alice')
  await user.click(screen.getByRole('button', { name: 'Go to next page' }))
  await user.click(screen.getByRole('button', { name: 'Collection status' }))
  await user.click(screen.getByRole('menuitem', { name: 'Desc' }))
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/option/rawdata/users',
      expect.objectContaining({
        params: {
          keyword: '',
          p: 1,
          page_size: 20,
          sort_by: 'allow_data_collection',
          sort_order: 'desc',
        },
      })
    )
  )
  await user.click(screen.getByRole('button', { name: 'Collection status' }))
  await user.click(screen.getByRole('menuitem', { name: 'Asc' }))
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/option/rawdata/users',
      expect.objectContaining({
        params: {
          keyword: '',
          p: 1,
          page_size: 20,
          sort_by: 'allow_data_collection',
          sort_order: 'asc',
        },
      })
    )
  )
})
