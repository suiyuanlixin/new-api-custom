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
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { SettingsPage } from '../settings-page'

it('reports a failed settings refresh without discarding the current edits', async () => {
  const response = {
    success: true,
    data: [{ key: 'siteName', value: 'Studio' }],
  }
  const get = vi
    .spyOn(api, 'get')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue({ data: response })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['system-options'], response)
  const root = createRootRoute({
    component: () => (
      <SettingsPage
        routePath='__root__'
        defaultSection='site'
        defaultSettings={{ siteName: '' }}
        getSectionMeta={() => ({ titleKey: 'Site information' })}
        getSectionContent={(_, settings) => (
          <input aria-label='Site name' defaultValue={settings.siteName} />
        )}
      />
    ),
  })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const user = userEvent.setup()
  try {
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )
    const input = await screen.findByRole('textbox', { name: 'Site name' })
    expect(input).toHaveValue('Studio')
    await user.type(input, ' West')
    await act(() => client.invalidateQueries({ queryKey: ['system-options'] }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Refresh failed')
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    )
    expect(
      await screen.findByRole('textbox', { name: 'Site name' })
    ).toHaveValue('Studio West')
  } finally {
    client.clear()
    get.mockRestore()
  }
})
