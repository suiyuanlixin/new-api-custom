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
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'

import { SiteSettings } from '../../site'

it('groups related site settings in four named panels in the same form', async () => {
  const user = userEvent.setup()
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const page = createRoute({
    getParentRoute: () => auth,
    path: 'system-settings/site/$section',
    component: SiteSettings,
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([page])]),
    history: createMemoryHistory({
      initialEntries: ['/system-settings/site/system-info'],
    }),
  })
  await router.load()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['system-options'], {
    success: true,
    data: [{ key: 'SystemName', value: 'Demo' }],
  })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  const input = await screen.findByDisplayValue('Demo')
  for (const [name, field] of [
    ['Site & Branding', 'System Name'],
    ['Service addresses', 'Server Address'],
    ['Page content', 'Footer copyright year'],
    ['Legal', 'Privacy Policy'],
  ] as const) {
    const section = screen.getByRole('region', { name })
    expect(section).toHaveClass('rounded-panel', 'bg-card')
    expect(within(section).getByText(field)).toBeVisible()
    expect(section.closest('form')).toBe(input.closest('form'))
    expect(section.parentElement?.closest('.rounded-panel')).toBeNull()
  }
  const save = screen.getByRole('button', { name: 'Save Changes' })
  const reset = screen.getByRole('button', { name: 'Reset' })
  expect(input.closest('form')).not.toContainElement(save)
  expect(reset).toBeDisabled()
  await user.type(input, '!')
  expect(reset).toBeEnabled()
  await user.click(reset)
  expect(input).toHaveValue('Demo')
  client.clear()
})
