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

For commercial licensing, please contact [REDACTED]
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { estimatePrice, extendDeployment, getDeployment } from '../api'
import { ExtendDeploymentDialog } from '../components/dialogs/extend-deployment-dialog'

vi.mock('../api', () => ({
  estimatePrice: vi.fn(),
  extendDeployment: vi.fn(),
  getDeployment: vi.fn(),
}))

const loadDeployment = vi.mocked(getDeployment)
const loadEstimate = vi.mocked(estimatePrice)

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <ExtendDeploymentDialog
        open
        deploymentId={17}
        onOpenChange={() => undefined}
      />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  loadDeployment.mockReset()
  loadEstimate.mockReset()
  vi.mocked(extendDeployment).mockReset()
})

describe('extend deployment dialog', () => {
  it('shows price estimate failures and keeps the action disabled until retry succeeds', async () => {
    loadDeployment.mockResolvedValue({
      success: true,
      data: {
        hardware_id: 1,
        gpus_per_container: 1,
        total_containers: 1,
        locations: [{ id: 2 }],
      },
    })
    loadEstimate
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce({
        success: true,
        data: { total_cost: 12, currency: 'usdc' },
      })

    renderDialog()

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load')
    expect(screen.getByRole('button', { name: 'Extend' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('12 USDC')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Extend' })).toBeEnabled()
    expect(extendDeployment).not.toHaveBeenCalled()
  })
})
