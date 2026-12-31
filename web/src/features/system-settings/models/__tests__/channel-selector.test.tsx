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
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { ChannelSelectorDialog } from '../channel-selector-dialog'

it('keeps draft checks until available channels or saved selections change', async () => {
  const user = userEvent.setup()
  const props = {
    open: true,
    channels: [
      { id: 7, name: 'East', base_url: 'https://east.test', status: 1 },
      { id: 8, name: 'West', base_url: 'https://west.test', status: 1 },
    ],
    selectedChannelIds: [7, 9],
    channelEndpoints: {},
    onChannelEndpointsChange: vi.fn(),
    onSelectedChannelIdsChange: vi.fn(),
    onOpenChange: vi.fn(),
    onConfirm: vi.fn(),
  }
  const { rerender } = render(<ChannelSelectorDialog {...props} />)
  const east = screen.getByRole('checkbox', { name: 'Select East' })
  const west = screen.getByRole('checkbox', { name: 'Select West' })
  expect(east).toBeChecked()
  expect(west).not.toBeChecked()
  await user.click(west)
  rerender(
    <ChannelSelectorDialog {...props} channelEndpoints={{ 8: '/custom' }} />
  )
  expect(screen.getByRole('checkbox', { name: 'Select West' })).toBeChecked()
  expect(props.onSelectedChannelIdsChange).not.toHaveBeenCalled()

  const channels = props.channels.slice(1)
  rerender(<ChannelSelectorDialog {...props} channels={channels} />)
  expect(
    screen.getByRole('checkbox', { name: 'Select West' })
  ).not.toBeChecked()
  rerender(
    <ChannelSelectorDialog
      {...props}
      channels={channels}
      selectedChannelIds={[8]}
    />
  )
  expect(screen.getByRole('checkbox', { name: 'Select West' })).toBeChecked()
  rerender(
    <ChannelSelectorDialog
      {...props}
      channels={channels}
      selectedChannelIds={[]}
    />
  )
  expect(
    screen.getByRole('checkbox', { name: 'Select West' })
  ).not.toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Confirm Selection' }))
  expect(props.onConfirm).toHaveBeenCalledWith([])
})
