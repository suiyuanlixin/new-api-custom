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

import { getDeploymentLogs, listDeploymentContainers } from '../api'
import { ViewLogsDialog } from '../components/dialogs/view-logs-dialog'

vi.mock('../api', () => ({
  getDeploymentLogs: vi.fn(),
  listDeploymentContainers: vi.fn(),
}))

const listContainers = vi.mocked(listDeploymentContainers)
const getLogs = vi.mocked(getDeploymentLogs)

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <ViewLogsDialog open deploymentId={17} onOpenChange={() => undefined} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  listContainers.mockReset()
  getLogs.mockReset()
})

describe('deployment logs dialog', () => {
  it('shows a recoverable error when loading containers fails', async () => {
    listContainers
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce({ success: true, data: { containers: [] } })

    renderDialog()

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load')

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('No containers')).toBeVisible()
    expect(listContainers).toHaveBeenCalledTimes(2)
  })

  it('labels both selectors and retries a failed log request', async () => {
    listContainers.mockResolvedValue({
      success: true,
      data: { containers: [{ container_id: 'worker-1' }] },
    })
    getLogs
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce({ success: true, data: 'worker ready' })

    renderDialog()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to load logs'
    )
    expect(screen.getByLabelText('Container')).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Stream' })).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('worker ready')).toBeVisible()
    expect(getLogs).toHaveBeenCalledTimes(2)
  })
})
