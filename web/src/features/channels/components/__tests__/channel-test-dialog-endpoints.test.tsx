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
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import type { TaskPluginOption } from '../../api'
import { channelsQueryKeys } from '../../lib'
import { channelSchema, type Channel } from '../../types'
import { ChannelsProvider, useChannels } from '../channels-provider'
import { ChannelTestDialog } from '../dialogs/channel-test-dialog'

const originalAuth = useAuthStore.getState().auth
const pluginOptions: TaskPluginOption[] = [
  {
    key: 'relay-x',
    name: 'Relay X',
    models: ['model-a'],
    provider: true,
    relayPaths: ['/v1/responses', '/v1/messages'],
  },
]

function OpenDialog(props: {
  channel: Channel
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const { setCurrentRow } = useChannels()
  useEffect(() => {
    setCurrentRow(props.channel)
  }, [props.channel, setCurrentRow])
  return (
    <ChannelTestDialog
      open={props.open ?? true}
      onOpenChange={props.onOpenChange ?? (() => {})}
    />
  )
}

function channel(type: number, setting = '') {
  return channelSchema.parse({
    id: 9,
    name: 'Test channel',
    type,
    key: '',
    status: 1,
    created_time: 1,
    test_time: 0,
    response_time: 0,
    balance_updated_time: 0,
    models: 'model-a',
    setting,
  })
}

beforeEach(() => {
  useAuthStore.setState({
    auth: {
      ...originalAuth,
      user: { id: 1, username: 'root', role: ROLE.SUPER_ADMIN },
    },
  })
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/task_plugin_options') {
      return { data: { success: true, data: pluginOptions } }
    }
    throw new Error(`Unexpected GET ${url}`)
  })
})

afterEach(() => {
  cleanup()
  useAuthStore.setState({ auth: originalAuth })
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function endpointOptions() {
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('combobox', { name: 'Endpoint Type' })
  )
  return within(await screen.findByRole('listbox'))
    .getAllByRole('option')
    .map((option) => option.textContent)
}

test('shows channel tests in a bounded modal and closes it with Escape', async () => {
  const onOpenChange = vi.fn()
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChannelsProvider>
        <OpenDialog channel={channel(1)} onOpenChange={onOpenChange} />
      </ChannelsProvider>
    </QueryClientProvider>
  )
  const dialog = await screen.findByRole('dialog', {
    name: /Test Channel Connection.*Test channel/,
  })
  expect(dialog).toHaveClass(
    'overlay-dialog',
    'w-[calc(100%-2rem)]',
    'sm:max-w-4xl'
  )
  await waitFor(() =>
    expect(
      within(dialog).getByText('Test channel').closest('[tabindex="-1"]')
    ).toHaveFocus()
  )
  expect(dialog).not.toHaveAttribute('data-workspace-page')
  expect(within(dialog).getByRole('button', { name: 'Close' })).toBeEnabled()
  expect(within(dialog).queryByRole('button', { name: 'Back' })).toBeNull()
  await user.click(
    within(dialog).getByRole('checkbox', { name: 'Select model model-a' })
  )
  const toolbar = within(dialog).getByRole('toolbar')
  expect(toolbar).not.toHaveClass('fixed')
  expect(toolbar).not.toHaveClass('sticky')
  expect(
    within(dialog).getByRole('button', { name: 'Go to next page' })
  ).toAppearBefore(toolbar)
  await user.keyboard('{Escape}')
  expect(onOpenChange).toHaveBeenCalledWith(false)
})

test.each([
  { action: 'Test Connection', models: 'model-a' },
  {
    action: 'Test all 6 models',
    models: 'model-a,model-b,model-c,model-d,model-e,model-f',
  },
])(
  '$action finishing after reopen refreshes the list without changing the new test session',
  async ({ action, models }) => {
    const client = new QueryClient()
    const row = { ...channel(1), models }
    const list = channelsQueryKeys.list({})
    client.setQueryData(list, { data: { items: [row] } })
    const user = userEvent.setup()
    const close = vi.fn()
    const view = (open: boolean) => (
      <QueryClientProvider client={client}>
        <ChannelsProvider>
          <OpenDialog channel={row} open={open} onOpenChange={close} />
        </ChannelsProvider>
      </QueryClientProvider>
    )
    const { rerender } = render(view(true))
    let finish!: () => void
    const response = new Promise<void>((resolve) => {
      finish = resolve
    })
    vi.mocked(api.get).mockImplementation(async () => {
      await response
      return { data: { success: true, data: { response_time: 123 } } }
    })
    await user.click(await screen.findByRole('button', { name: action }))
    expect(screen.getByRole('row', { name: /model-a/ })).toHaveTextContent(
      'Testing...'
    )
    const started = vi.mocked(api.get).mock.calls.length
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(close).toHaveBeenCalledWith(false)
    rerender(view(false))
    rerender(view(true))
    const selection = await screen.findByRole('checkbox', {
      name: 'Select model model-a',
    })
    await user.click(selection)
    await act(async () => {
      finish()
      await response
    })
    await waitFor(() =>
      expect(client.getQueryData(list)).toMatchObject({
        data: { items: [{ response_time: 123 }] },
      })
    )
    expect(api.get).toHaveBeenCalledTimes(started)
    expect(screen.getByRole('row', { name: /model-a/ })).toHaveTextContent(
      'Not tested'
    )
    expect(selection).toBeChecked()
    client.clear()
  }
)

test.each([
  { width: 390, side: 'bottom' },
  { width: 1200, side: 'right' },
])(
  'opens failed test details from the $side at $width px and returns to the test modal on close',
  async ({ width, side }) => {
    vi.stubGlobal('innerWidth', width)
    const user = userEvent.setup()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChannelsProvider>
          <OpenDialog channel={channel(1)} />
        </ChannelsProvider>
      </QueryClientProvider>
    )
    const testDialog = await screen.findByRole('dialog')
    const statusColumn = within(testDialog).queryByRole('columnheader', {
      name: 'Status',
    })
    if (side === 'bottom') {
      expect(statusColumn).toBeNull()
      expect(
        within(testDialog).getByText('Not tested').closest('td')
      ).toHaveTextContent('model-a')
    } else {
      expect(statusColumn).toBeVisible()
    }
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { success: false, message: 'Failed test\nProvider details' },
    })
    await user.click(
      within(testDialog).getByRole('button', { name: 'Test Connection' })
    )
    await user.click(
      await within(testDialog).findByRole('button', { name: 'Details' })
    )
    const details = await screen.findByRole('dialog', { name: 'Details' })
    expect(details).toHaveClass('overlay-sheet')
    expect(details).toHaveAttribute('data-side', side)
    expect(details).not.toHaveAttribute('data-workspace-page')
    expect(details).toHaveTextContent('Provider details')
    await user.click(within(details).getByRole('button', { name: 'Close' }))
    expect(
      await screen.findByRole('dialog', { name: /Test Channel Connection/ })
    ).toBe(testDialog)
    expect(within(testDialog).getByText('Failed')).toBeVisible()
  }
)

test('a plugin channel offers only the endpoints its plugin relays', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChannelsProvider>
        <OpenDialog channel={channel(61, '{"task_plugin_key":"relay-x"}')} />
      </ChannelsProvider>
    </QueryClientProvider>
  )

  await vi.waitFor(() =>
    expect(api.get).toHaveBeenCalledWith('/api/task_plugin_options')
  )
  expect(await endpointOptions()).toEqual([
    'Auto detect (default)',
    'OpenAI Responses (/v1/responses)',
    'Anthropic (/v1/messages)',
  ])
})

test('a built-in channel offers every endpoint', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChannelsProvider>
        <OpenDialog channel={channel(1)} />
      </ChannelsProvider>
    </QueryClientProvider>
  )

  const options = await endpointOptions()
  expect(options).toHaveLength(9)
  expect(options).toContain('OpenAI (/v1/chat/completions)')
  expect(api.get).not.toHaveBeenCalledWith('/api/task_plugin_options')
})

test('every untested model row leads its status with a dot', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChannelsProvider>
        <OpenDialog channel={channel(1)} />
      </ChannelsProvider>
    </QueryClientProvider>
  )

  const badges = await screen.findAllByText('Not tested')
  expect(badges.length).toBeGreaterThan(0)
  for (const label of badges) {
    const badge = label.closest('[data-slot="status-badge"]')
    const dot = label.previousElementSibling
    expect(badge).toHaveClass('text-muted-foreground')
    expect(dot).toHaveClass('rounded-full', 'bg-neutral', 'size-1.5')
    expect(dot).toHaveAttribute('aria-hidden', 'true')
    expect(dot?.querySelector('svg')).toBeNull()
  }
})
