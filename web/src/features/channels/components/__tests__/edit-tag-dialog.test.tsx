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
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { assert, beforeAll, expect, it } from 'vitest'

import { Button } from '@/components/ui/button'

import { ChannelsProvider, useChannels } from '../channels-provider'
import { EditTagDialog } from '../dialogs/edit-tag-dialog'

beforeAll(() => {
  if (typeof HTMLElement.prototype.getAnimations === 'function') return
  HTMLElement.prototype.getAnimations = () => []
  return () => {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})

function TagEditor() {
  const { open, setOpen, setCurrentTag } = useChannels()
  return (
    <>
      <Button
        type='button'
        onClick={() => {
          setCurrentTag('East')
          setOpen('edit-tag')
        }}
      >
        Edit East
      </Button>
      <EditTagDialog
        open={open === 'edit-tag'}
        onOpenChange={() => setOpen(null)}
      />
    </>
  )
}

it('preserves a tag draft while scrolling and resets it when reopened', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  })
  client.setQueryData(['tag-models', 'East'], {
    success: true,
    data: 'alpha,beta',
  })
  client.setQueryData(['all-models'], { success: true, data: [] })
  client.setQueryData(['groups'], { success: true, data: [] })
  const view = render(
    <QueryClientProvider client={client}>
      <ChannelsProvider>
        <TagEditor />
      </ChannelsProvider>
    </QueryClientProvider>
  )
  const edit = screen.getByRole('button', { name: 'Edit East' })
  await user.click(edit)
  const tag = await screen.findByDisplayValue('East')
  expect(tag.closest('[data-slot=scroll-area]')).not.toHaveClass('pr-4')
  await user.type(tag, ' draft')
  const viewport = tag.closest('[data-slot=scroll-area-viewport]')
  assert.isNotNull(viewport)
  fireEvent.scroll(viewport, { target: { scrollTop: 100 } })
  await user.click(screen.getByText(/alpha ×/))
  expect(tag).toHaveValue('East draft')
  expect(screen.queryByText(/alpha ×/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Back' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await user.click(edit)
  expect(await screen.findByDisplayValue('East')).toBeVisible()
  expect(screen.getByText(/alpha ×/)).toBeVisible()
  view.unmount()
  client.clear()
})
