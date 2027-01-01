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
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'

import { Toaster } from '../sonner'

afterEach(() => {
  cleanup()
  toast.dismiss()
})

it.each([
  ['success', 'info', 'bg-tone-blue'],
  ['info', 'info', 'bg-tone-blue'],
  ['warning', 'warning', 'bg-tone-orange'],
  ['error', 'destructive', 'bg-tone-red'],
] as const)(
  'presents a %s message on an inverse surface with a distinct status icon',
  async (kind, tone, color) => {
    render(<Toaster position='top-center' closeButton />)
    toast[kind]('Message')
    const item = await screen.findByRole('listitem')
    expect(item).toHaveClass(
      'bg-foreground',
      'text-background',
      'rounded-panel',
      'w-full'
    )
    expect(item).toHaveAttribute('data-styled', 'false')
    expect(item.querySelector(`[data-icon-tone="${tone}"]`)).toHaveClass(color)
    expect(within(item).getByRole('button', { name: 'Close' })).toHaveClass(
      'end-2',
      'top-2'
    )
  }
)

it('announces long text and supports keyboard dismissal without invoking its action', async () => {
  const user = userEvent.setup()
  const onDismiss = vi.fn()
  const onClick = vi.fn()
  const description = 'model-name-without-spaces'.repeat(8)
  render(<Toaster closeButton theme='dark' position='top-center' />)
  toast.info('Processing complete', {
    description,
    action: { label: 'View', onClick },
    onDismiss,
  })
  expect(await screen.findByText(description)).toHaveClass(
    'wrap-anywhere',
    'text-inherit!'
  )
  expect(screen.getByRole('region', { name: /Notifications/ })).toHaveAttribute(
    'aria-live',
    'polite'
  )
  expect(screen.getByRole('list')).toHaveAttribute('data-sonner-theme', 'dark')
  expect(screen.getByRole('listitem')).toHaveClass('flex-wrap')
  await user.keyboard('{Alt>}t{/Alt}')
  expect(screen.getByRole('list')).toHaveFocus()
  await user.tab()
  await user.tab()
  expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(onDismiss).toHaveBeenCalledTimes(1)
  expect(onClick).not.toHaveBeenCalled()
  await waitFor(() =>
    expect(screen.queryByText(description)).not.toBeInTheDocument()
  )
})

it('updates a loading notification in place and preserves its action when it finishes', async () => {
  const user = userEvent.setup()
  const onClick = vi.fn()
  render(<Toaster closeButton />)
  const id = toast.loading('In progress')
  await screen.findByText('In progress')
  expect(
    screen.queryByRole('button', { name: 'Close' })
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('listitem').querySelector('.animate-spin')
  ).toBeInTheDocument()
  toast.success('Finished', { id, action: { label: 'Open', onClick } })
  const action = await screen.findByRole('button', { name: 'Open' })
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.queryByText('In progress')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
  action.focus()
  await user.keyboard('{Enter}')
  expect(onClick).toHaveBeenCalledTimes(1)
})
