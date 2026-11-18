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
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { RawdataUserSelector } from '../rawdata-user-selector'

function renderSelector(selected: number[] = [], disabled = false) {
  const onChange = vi.fn()
  const onSubmit = vi.fn()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  function Fixture() {
    const [ids, setIds] = useState(selected)
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <RawdataUserSelector
          selected={ids}
          disabled={disabled}
          onChange={(next) => {
            setIds(next)
            onChange(next)
          }}
        />
        <button type='submit'>Save</button>
      </form>
    )
  }
  render(
    <QueryClientProvider client={client}>
      <Fixture />
    </QueryClientProvider>
  )
  return { onChange, onSubmit }
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    const id = Number(url.split('/').at(-1))
    return {
      data: {
        success: true,
        data: { id, username: `user-${id}`, display_name: `Name ${id}` },
      },
    }
  })
})

test('an exact ID lookup finds users beyond the first page and requires explicit addition without submitting settings', async () => {
  const user = userEvent.setup()
  const { onChange, onSubmit } = renderSelector()
  const search = screen.getByRole('textbox', { name: 'Search by user ID' })
  expect(api.get).not.toHaveBeenCalled()
  await user.type(search, '10501{Enter}')
  expect(await screen.findByText('Name 10501')).toBeInTheDocument()
  expect(screen.getByText('user-10501')).toBeInTheDocument()
  expect(api.get).toHaveBeenCalledWith('/api/user/10501')
  expect(onChange).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Add to exclusions' }))
  expect(onChange).toHaveBeenLastCalledWith([10501])
  expect(
    screen.getByRole('button', { name: 'Already excluded' })
  ).toBeDisabled()
  const list = screen.getByRole('list', { name: 'Excluded users' })
  expect(within(list).getByText('Name 10501')).toBeInTheDocument()
  await user.click(
    within(list).getByRole('button', { name: 'Remove user #10501' })
  )
  expect(onChange).toHaveBeenLastCalledWith([])
  expect(
    screen.getByRole('button', { name: 'Add to exclusions' })
  ).toBeEnabled()
})

test('invalid IDs cannot start a lookup or submit the surrounding form', async () => {
  const { onSubmit } = renderSelector()
  const search = screen.getByRole('textbox', { name: 'Search by user ID' })
  for (const value of ['0', '-1', '1.5', '1e3', 'alice', '9007199254740992']) {
    fireEvent.change(search, { target: { value } })
    fireEvent.keyDown(search, { key: 'Enter' })
    expect(search).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled()
  }
  expect(api.get).not.toHaveBeenCalled()
  expect(onSubmit).not.toHaveBeenCalled()
})

test('editing the ID while a request is pending never offers the stale user for addition', async () => {
  const user = userEvent.setup()
  let resolve!: (value: unknown) => void
  vi.mocked(api.get).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done
      })
  )
  renderSelector()
  const search = screen.getByRole('textbox', { name: 'Search by user ID' })
  await user.type(search, '101{Enter}')
  expect(screen.getByRole('button', { name: 'Searching...' })).toBeDisabled()
  await user.clear(search)
  await user.type(search, '202')
  await act(async () => {
    resolve({
      data: { success: true, data: { id: 101, username: 'old-user' } },
    })
  })
  expect(screen.queryByText('old-user')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Add to exclusions' })
  ).not.toBeInTheDocument()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Name 202')).toBeInTheDocument()
})

test('persisted exclusions stay scrollable with every name shown and unavailable users removable', async () => {
  const user = userEvent.setup()
  const selected = Array.from({ length: 11 }, (_, index) => 1000 + index)
  vi.mocked(api.get).mockImplementation(async (url) => {
    const id = Number(url.split('/').at(-1))
    if (id === 1010) {
      return { data: { success: false, message: 'User does not exist' } }
    }
    return {
      data: {
        success: true,
        data: { id, username: `user-${id}`, display_name: `Name ${id}` },
      },
    }
  })
  const { onChange } = renderSelector(selected)
  const list = screen.getByRole('list', { name: 'Excluded users' })
  expect(await within(list).findByText('Name 1009')).toBeInTheDocument()
  expect(
    await within(list).findByText('User details unavailable')
  ).toBeInTheDocument()
  expect(within(list).getAllByRole('listitem')).toHaveLength(11)
  expect(list).toHaveClass('max-h-64', 'overflow-y-auto')
  expect(onChange).not.toHaveBeenCalled()
  await user.click(
    within(list).getByRole('button', { name: 'Remove user #1010' })
  )
  expect(onChange).toHaveBeenLastCalledWith(selected.slice(0, -1))
})

test('failed ID searches display the server error and can be retried without adding an unverified ID', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValueOnce({
    data: { success: false, message: 'User does not exist' },
  })
  const { onChange } = renderSelector()
  await user.type(
    screen.getByRole('textbox', { name: 'Search by user ID' }),
    '999{Enter}'
  )
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'User does not exist'
  )
  expect(
    screen.queryByRole('button', { name: 'Add to exclusions' })
  ).not.toBeInTheDocument()
  expect(onChange).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Search' }))
  expect(await screen.findByText('Name 999')).toBeInTheDocument()
})

test('disabled exclusions cannot be edited or removed', async () => {
  renderSelector([7], true)
  expect(
    screen.getByRole('textbox', { name: 'Search by user ID' })
  ).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled()
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Remove user #7' })
    ).toBeDisabled()
  )
})
