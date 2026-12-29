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
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { UptimeKumaSection } from '../uptime-kuma-section'

const client = new QueryClient()

afterEach(() => {
  cleanup()
  client.clear()
})

it.each([
  {
    name: 'preserves a legacy audience on rename',
    flag: {},
    initial: 'Signed-in users only',
    select: '',
    expected: {},
  },
  {
    name: 'publishes a hidden group only when selected',
    flag: { public: false },
    initial: 'Not shown',
    select: 'Include visitors',
    expected: { public: true },
  },
  {
    name: 'removes visitor access without hiding a group from signed-in users',
    flag: { public: true },
    initial: 'Include visitors',
    select: 'Signed-in users only',
    expected: {},
  },
  {
    name: 'can hide a legacy group',
    flag: {},
    initial: 'Signed-in users only',
    select: 'Not shown',
    expected: { public: false },
  },
])('$name', async ({ flag, initial, select, expected }) => {
  const user = userEvent.setup()
  const save = vi
    .spyOn(api, 'put')
    .mockResolvedValue({ data: { success: true } })
  const group = {
    id: 1,
    url: 'https://kuma.example',
    slug: 'services',
    categoryName: 'Services',
    bindings: [],
  }
  render(
    <QueryClientProvider client={client}>
      <UptimeKumaSection data={JSON.stringify([{ ...group, ...flag }])} />
    </QueryClientProvider>
  )

  await user.click(await screen.findByRole('button', { name: 'Edit' }))
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Edit Uptime Kuma Group' })
  )
  const visibility = dialog.getByRole('combobox', {
    name: 'Status page visibility',
  })
  expect(visibility).toHaveTextContent(initial)
  if (select) {
    await user.click(visibility)
    await user.click(await screen.findByRole('option', { name: select }))
    expect(visibility).toHaveTextContent(select)
  }
  const category = dialog.getByRole('textbox', { name: 'Category Name' })
  await user.clear(category)
  await user.type(category, 'Gateway')
  await user.click(dialog.getByRole('button', { name: 'Update' }))
  await user.click(screen.getByRole('button', { name: 'Save Settings' }))
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith('/api/option/', {
      key: 'console_setting.uptime_kuma_groups',
      value: expect.any(String),
    })
  )
  const payload = save.mock.calls[0][1] as { value: string }
  expect(JSON.parse(payload.value)).toEqual([
    { ...group, categoryName: 'Gateway', ...expected },
  ])
})
