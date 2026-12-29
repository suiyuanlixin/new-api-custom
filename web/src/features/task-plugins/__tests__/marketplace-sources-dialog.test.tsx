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

import { listMarketplaceSources, updateMarketplaceSources } from '../api'
import { MarketplaceSourcesDialog } from '../components/marketplace-sources-dialog'

vi.mock('../api', () => ({
  listMarketplaceSources: vi.fn(),
  updateMarketplaceSources: vi.fn(),
}))

const listSources = vi.mocked(listMarketplaceSources)

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MarketplaceSourcesDialog open onOpenChange={() => undefined} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  listSources.mockReset()
  vi.mocked(updateMarketplaceSources).mockReset()
})

describe('marketplace sources dialog', () => {
  it('blocks editing until the saved sources load and offers a retry', async () => {
    listSources
      .mockRejectedValueOnce(new Error('temporary failure'))
      .mockResolvedValueOnce([])

    renderDialog()

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load')
    expect(screen.queryByRole('button', { name: 'Add source' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(
      await screen.findByText('No marketplace sources configured.')
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Add source' })).toBeEnabled()
    expect(listSources).toHaveBeenCalledTimes(2)
  })
})
