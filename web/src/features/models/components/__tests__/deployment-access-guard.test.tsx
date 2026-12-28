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
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { DeploymentAccessGuard } from '../deployment-access-guard'

it.each([
  ['loading', 'Loading configuration'],
  ['disabled', 'Model deployment service is disabled'],
  ['error', 'Connection failed'],
])(
  'places the %s deployment notice inside a page panel',
  async (state, label) => {
    const router = createRouter({
      history: createMemoryHistory(),
      routeTree: createRootRoute({
        component: () => (
          <DeploymentAccessGuard
            loading={state === 'loading'}
            connectionLoading={false}
            isEnabled={state !== 'disabled'}
            connectionOk={false}
            connectionError='Unavailable'
            onRetry={vi.fn()}
          >
            Deployments
          </DeploymentAccessGuard>
        ),
      }),
    })
    await router.load()
    render(<RouterProvider router={router} />)
    expect(
      (await screen.findByText(label)).closest('[data-slot=card]')
    ).toHaveClass('w-full')
    expect(screen.queryByText('Deployments')).not.toBeInTheDocument()
  }
)
