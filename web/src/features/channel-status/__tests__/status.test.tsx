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
import { AxiosError, AxiosHeaders } from 'axios'
import { createInstance } from 'i18next'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type {
  UptimeGroupResult,
  UptimeHeartbeat,
  UptimeMonitor,
} from '@/features/dashboard/types'
import { api } from '@/lib/api'
import { createAppQueryClient } from '@/lib/query-client'
import { useAuthStore } from '@/stores/auth-store'

import { ChannelStatus } from '..'
import { HeartbeatHistory } from '../components/heartbeat-history'
import { MonitorGroupCard } from '../components/monitor-card'

const groups: UptimeGroupResult[] = [
  {
    categoryName: 'Production',
    monitors: [
      { name: 'OpenAI primary', group: 'Asia', status: 1, uptime: 0.9987 },
      { name: 'Anthropic backup', group: 'Europe', status: 0, uptime: 0 },
      { name: 'Gemini pending', group: 'Asia', status: 2, uptime: 0.75 },
    ],
  },
  {
    categoryName: 'Preview',
    monitors: [
      { name: 'Scheduled service', status: 3, uptime: 1 },
      { name: 'Unreported service', status: -1, uptime: -1 },
    ],
  },
]

const groupedMonitors: UptimeMonitor[] = [
  {
    id: 1,
    name: 'Region Alpha',
    group: 'Priority pool',
    status: 1,
    uptime: 0.99,
    heartbeats: [{ status: 1, time: '2026-10-13T01:00:00Z', ping: 42 }],
  },
  {
    id: 2,
    name: 'Region Beta',
    group: 'Priority pool',
    status: 0,
    uptime: 0.4,
    heartbeats: [{ status: 0, time: '2026-10-13T01:00:00Z', ping: 150 }],
  },
  {
    id: 3,
    name: 'Region Gamma',
    group: 'Priority pool',
    status: 3,
    uptime: 1,
    heartbeats: [{ status: 3, time: '2026-10-13T01:00:00Z', ping: 0 }],
  },
]

const categoryWithGroups: UptimeGroupResult = {
  categoryName: 'Gateway routes',
  pageTitle: 'Kuma display title',
  monitors: groupedMonitors,
  groups: [
    { id: 10, name: 'Priority pool', monitors: groupedMonitors.slice(0, 2) },
    { id: 20, name: 'Priority pool', monitors: groupedMonitors.slice(2) },
  ],
}

let client: QueryClient
let testLanguage: ReturnType<typeof createInstance>
const getAnimationsDescriptor = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'getAnimations'
)

function Wrapper(props: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={testLanguage}>{props.children}</I18nextProvider>
    </QueryClientProvider>
  )
}

beforeEach(async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['status'], {})
  client.setQueryData(['pricing'], { success: true, data: [], vendors: [] })
  testLanguage = createInstance()
  await testLanguage.init({
    lng: 'en',
    fallbackLng: 'en',
    resources: {},
    // Match the production React configuration when interpolating dates.
    interpolation: { escapeValue: false },
  })
  // jsdom omits the browser animation API used by the real overview ScrollArea.
  Object.defineProperty(HTMLElement.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  })
})

afterEach(() => {
  cleanup()
  useAuthStore.getState().auth.reset()
  client.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
  if (getAnimationsDescriptor) {
    Object.defineProperty(
      HTMLElement.prototype,
      'getAnimations',
      getAnimationsDescriptor
    )
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  }
})

it('opens the status filter below its trigger without overlapping the selected item', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: groups },
  })
  const user = userEvent.setup()
  render(<ChannelStatus />, { wrapper: Wrapper })

  await user.click(
    await screen.findByRole('combobox', { name: 'Filter by status' })
  )

  const popup = screen
    .getByRole('listbox')
    .closest('[data-slot="select-content"]')
  expect(popup).toHaveAttribute('data-align-trigger', 'false')
  expect(popup).toHaveAttribute('data-side', 'bottom')
})

it('offers only statuses present in nested monitor data and keeps them available after filtering', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: [categoryWithGroups] },
  })
  const user = userEvent.setup()
  render(<ChannelStatus />, { wrapper: Wrapper })
  const filter = await screen.findByRole('combobox', {
    name: 'Filter by status',
  })

  await user.click(filter)
  expect(
    screen.getAllByRole('option').map((option) => option.textContent)
  ).toEqual(['All statuses', 'Operational', 'Down', 'Maintenance'])
  await user.click(screen.getByRole('option', { name: 'Down' }))
  await user.click(filter)
  expect(
    screen.getAllByRole('option').map((option) => option.textContent)
  ).toEqual(['All statuses', 'Operational', 'Down', 'Maintenance'])
})

it('resets a removed status after refresh and does not restore it when the status returns', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: [categoryWithGroups] },
  })
  const user = userEvent.setup()
  render(<ChannelStatus />, { wrapper: Wrapper })
  const filter = await screen.findByRole('combobox', {
    name: 'Filter by status',
  })
  await user.click(filter)
  await user.click(screen.getByRole('option', { name: 'Down' }))

  get.mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'Gateway routes',
          monitors: [],
          groups: [
            { id: 10, name: 'Priority pool', monitors: [groupedMonitors[0]] },
          ],
        },
      ],
    },
  })
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  await waitFor(() => expect(filter).toHaveTextContent('All statuses'))
  expect(
    screen.getByRole('heading', { name: 'Region Alpha', level: 4 })
  ).toBeVisible()
  await user.click(filter)
  expect(
    screen.getAllByRole('option').map((option) => option.textContent)
  ).toEqual(['All statuses', 'Operational'])
  await user.keyboard('{Escape}')

  get.mockResolvedValue({ data: { success: true, data: [categoryWithGroups] } })
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByRole('heading', { name: 'Region Gamma', level: 4 })
  expect(filter).toHaveTextContent('All statuses')
})

it.each([
  { statuses: [-1, 99], expected: ['All statuses', 'Unknown'] },
  { statuses: [], expected: ['All statuses'] },
])('limits status options for $statuses', async ({ statuses, expected }) => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'Preview',
          monitors: statuses.map((status, index) => ({
            name: `Monitor ${index}`,
            status,
            uptime: 1,
          })),
        },
      ],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })
  await userEvent.click(
    await screen.findByRole('combobox', { name: 'Filter by status' })
  )
  expect(
    screen.getAllByRole('option').map((option) => option.textContent)
  ).toEqual(expected)
})

it('starts a new grid for each vendor and sorts cards only within that vendor', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'OpenAI',
          monitors: [],
          groups: [
            { id: 1, name: 'ChatGPT Pro', monitors: [] },
            { id: 2, name: 'ChatGPT Plus', monitors: [] },
          ],
        },
        {
          categoryName: 'Google',
          monitors: [],
          groups: [{ id: 1, name: 'ChatGPT Premium', monitors: [] }],
        },
        { categoryName: 'Anthropic', monitors: [] },
      ],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })
  await screen.findByRole('heading', { name: 'ChatGPT Plus' })

  expect(
    screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
  ).toEqual(['OpenAI', 'Google', 'Anthropic'])
  const openAI = within(screen.getByRole('region', { name: 'OpenAI' }))
  const google = within(screen.getByRole('region', { name: 'Google' }))
  expect(
    within(openAI.getByRole('list'))
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent)
  ).toEqual(['ChatGPT Plus', 'ChatGPT Pro'])
  expect(
    within(google.getByRole('list')).getByRole('heading', {
      level: 3,
      name: 'ChatGPT Premium',
    })
  ).toBeVisible()
  expect(
    within(screen.getByRole('region', { name: 'Anthropic' })).getByRole(
      'status'
    )
  ).toBeVisible()
})

it('shows the first configured model while sorting switchable model IDs by catalog name', async () => {
  const user = userEvent.setup()
  render(
    <MonitorGroupCard
      group={{
        id: 10,
        name: 'ChatGPT Plus',
        monitors: [groupedMonitors[1], groupedMonitors[0]],
      }}
    />,
    { wrapper: Wrapper }
  )

  const selector = screen.getByRole('combobox', { name: 'Select Model' })
  expect(selector).toHaveTextContent('Region Beta')
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1)
  expect(
    screen.queryByRole('region', { name: 'Region Alpha' })
  ).not.toBeInTheDocument()
  expect(screen.getByText('40.00%')).toBeVisible()

  await user.click(selector)
  expect(
    screen.getAllByRole('option').map((option) => option.textContent)
  ).toEqual(['Region Alpha', 'Region Beta'])
  expect(screen.getByRole('option', { name: 'Region Beta' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await user.click(screen.getByRole('option', { name: 'Region Alpha' }))

  expect(selector).toHaveTextContent('Region Alpha')
  expect(selector).toHaveAttribute('aria-expanded', 'false')
  expect(
    screen.queryByRole('region', { name: 'Region Beta' })
  ).not.toBeInTheDocument()
  expect(screen.getByText('99.00%')).toBeVisible()
  expect(screen.getAllByRole('definition')[0]).toHaveTextContent('42 ms')
  expect(
    screen.getByRole('group', { name: 'Heartbeat history for Region Alpha' })
  ).toBeVisible()
  expect(screen.getAllByText('24h uptime')).toHaveLength(1)
})

it('retains the selected model across refreshes and falls back when that model is removed', async () => {
  const user = userEvent.setup()
  const group = {
    id: 10,
    name: 'ChatGPT Plus',
    monitors: groupedMonitors.slice(0, 2),
  }
  const view = render(<MonitorGroupCard group={group} />, { wrapper: Wrapper })
  const selector = screen.getByRole('combobox', { name: 'Select Model' })
  await user.click(selector)
  await user.click(screen.getByRole('option', { name: 'Region Beta' }))

  view.rerender(
    <MonitorGroupCard
      group={{
        ...group,
        monitors: [
          groupedMonitors[0],
          { ...groupedMonitors[1], uptime: 0.5 },
          groupedMonitors[2],
        ],
      }}
    />
  )
  expect(selector).toHaveTextContent('Region Beta')
  expect(screen.getByText('50.00%')).toBeVisible()

  view.rerender(
    <MonitorGroupCard group={{ ...group, monitors: [groupedMonitors[2]] }} />
  )
  expect(selector).toHaveTextContent('Region Gamma')
  expect(selector).toBeEnabled()
  selector.focus()
  await user.keyboard('{ArrowDown}')
  expect(selector).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getAllByRole('option')).toHaveLength(1)
  await user.keyboard('{Enter}')
  expect(selector).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getByRole('region', { name: 'Region Gamma' })).toBeVisible()
})

it('displays Kuma status meanings and 24-hour ratios while preserving a reported zero', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: groups } })
  render(<ChannelStatus />, { wrapper: Wrapper })

  await screen.findByRole('heading', { name: 'OpenAI primary' })
  expect(get).toHaveBeenCalledWith('/api/uptime/status')
  const monitors = screen.getAllByRole('heading', { level: 4 })
  const expected = [
    ['OpenAI primary', 'Operational', '99.87%'],
    ['Anthropic backup', 'Down', '0.00%'],
    ['Gemini pending', 'Pending', '75.00%'],
    ['Scheduled service', 'Maintenance', '100.00%'],
    ['Unreported service', 'Unknown', '—'],
  ]
  expect(monitors).toHaveLength(3)
  const user = userEvent.setup()
  for (const [name, status, uptime] of expected) {
    if (!screen.queryByRole('region', { name })) {
      const groupName = name === 'Gemini pending' ? 'Asia' : 'Ungrouped'
      const card = screen
        .getByRole('heading', { name: groupName, level: 3 })
        .closest('li')
      if (!card) throw new Error('Missing monitor group card')
      await user.click(
        within(card).getByRole('combobox', { name: 'Select Model' })
      )
      await user.click(screen.getByRole('option', { name }))
    }
    const monitor = screen.getByRole('region', { name })
    expect(
      within(monitor).getByRole('heading', { name, level: 4 })
    ).toBeVisible()
    expect(within(monitor).getByRole('img', { name: status })).toBeVisible()
    expect(
      within(monitor).getAllByText(uptime, { exact: true })[0]
    ).toBeVisible()
  }
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
  expect(screen.getByRole('heading', { name: 'Asia', level: 3 })).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'Europe', level: 3 })
  ).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'Ungrouped', level: 3 })
  ).toBeVisible()
  expect(screen.getByText('Showing 5 of 5 monitors')).toBeVisible()
})

it('searches monitor names and both group labels, then resets combined status filters', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: groups },
  })
  const user = userEvent.setup()
  render(<ChannelStatus />, { wrapper: Wrapper })
  const search = await screen.findByRole('textbox', {
    name: 'Search monitors or groups',
  })

  await user.type(search, '  OPENAI  ')
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'OpenAI primary' })).toBeVisible()
  await user.clear(search)
  await user.type(search, 'Asia')
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  await user.clear(search)
  await user.type(search, 'production')
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(2)
  expect(screen.getAllByRole('listitem')).toHaveLength(2)

  const filter = screen.getByRole('combobox', { name: 'Filter by status' })
  await user.click(filter)
  expect(filter).toHaveAttribute('aria-expanded', 'true')
  await user.click(screen.getByRole('option', { name: 'Down' }))
  expect(filter).toHaveAttribute('aria-expanded', 'false')
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(
    screen.getByRole('heading', { name: 'Anthropic backup' })
  ).toBeVisible()
  expect(screen.getByText('Showing 1 of 5 monitors')).toBeVisible()

  const reset = screen.getByRole('button', { name: 'Reset filters' })
  expect(reset).toHaveClass(
    'editorial-action',
    'bg-transparent',
    'h-8',
    'rounded-control',
    'text-sm'
  )
  expect(reset).not.toHaveClass('h-7')
  reset.focus()
  await user.keyboard('{Enter}')
  expect(search).toHaveValue('')
  expect(filter).toHaveTextContent('All statuses')
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(3)
  expect(screen.getAllByRole('listitem')).toHaveLength(3)
})

it('filters unknown statuses and offers reset when the current search has no matches', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: groups },
  })
  const user = userEvent.setup()
  render(<ChannelStatus />, { wrapper: Wrapper })
  const filter = await screen.findByRole('combobox', {
    name: 'Filter by status',
  })
  await user.click(filter)
  await user.click(screen.getByRole('option', { name: 'Unknown' }))
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(
    screen.getByRole('heading', { name: 'Unreported service' })
  ).toBeVisible()

  await user.type(
    screen.getByRole('textbox', { name: 'Search monitors or groups' }),
    'no matching service'
  )
  expect(screen.getByText('No matching monitors')).toBeVisible()
  expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
  await user.click(screen.getAllByRole('button', { name: 'Reset filters' })[1])
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(3)
  expect(screen.queryByText('No matching monitors')).not.toBeInTheDocument()
})

it.each(['network', 'business'] as const)(
  'offers retry after an initial %s failure and shows recovered data',
  async (failure) => {
    const get = vi.spyOn(api, 'get')
    if (failure === 'network') {
      get.mockRejectedValueOnce(new Error('Monitoring temporarily unavailable'))
    } else {
      get.mockResolvedValueOnce({
        data: {
          success: false,
          message: 'Monitoring temporarily unavailable',
          data: groups,
        },
      })
    }
    get.mockResolvedValue({ data: { success: true, data: groups } })
    render(<ChannelStatus />, { wrapper: Wrapper })

    expect(
      await screen.findByText('Unable to load channel status')
    ).toBeVisible()
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
    expect(
      screen.queryByText('No monitoring groups to display')
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(
      await screen.findByRole('heading', { name: 'OpenAI primary' })
    ).toBeVisible()
    expect(
      screen.queryByText('Unable to load channel status')
    ).not.toBeInTheDocument()
    expect(get).toHaveBeenCalledTimes(2)
  }
)

it('keeps the last successful monitor data visible instead of redirecting after an HTTP 500 refresh failure', async () => {
  const redirect = vi.fn()
  client = createAppQueryClient(redirect)
  client.setQueryData(['status'], {})
  client.setQueryData(['pricing'], { success: true, data: [], vendors: [] })
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValueOnce({ data: { success: true, data: groups } })
  get.mockRejectedValueOnce(
    new AxiosError(
      'Monitoring temporarily unavailable',
      'ERR_BAD_RESPONSE',
      undefined,
      undefined,
      {
        status: 500,
        statusText: 'Internal Server Error',
        data: { message: 'Monitoring temporarily unavailable' },
        headers: {},
        config: { headers: new AxiosHeaders() },
      }
    )
  )
  render(<ChannelStatus />, { wrapper: Wrapper })
  await screen.findByRole('heading', { name: 'OpenAI primary' })

  await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Refresh failed. Showing the last successfully fetched data.'
  )
  expect(screen.getByRole('heading', { name: 'OpenAI primary' })).toBeVisible()
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(3)
  expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled()
  expect(redirect).not.toHaveBeenCalled()
})

it.each([401, 403])(
  'discards previously visible monitors after a %i refresh',
  async (status) => {
    vi.spyOn(api, 'get')
      .mockResolvedValueOnce({ data: { success: true, data: groups } })
      .mockRejectedValueOnce({ response: { status } })
      .mockRejectedValueOnce(new Error('offline'))
    render(<ChannelStatus />, { wrapper: Wrapper })
    await screen.findByRole('heading', { name: 'OpenAI primary' })
    for (let i = 0; i < 2; i++) {
      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
      await screen.findByText('Unable to load channel status')
      expect(
        screen.queryByRole('heading', { name: 'OpenAI primary' })
      ).not.toBeInTheDocument()
    }
  }
)

it('disables refresh while the initial request is pending and enables it after loading', async () => {
  let resolveRequest!: (value: {
    data: { success: boolean; data: UptimeGroupResult[] }
  }) => void
  vi.spyOn(api, 'get').mockReturnValue(
    new Promise((resolve) => {
      resolveRequest = resolve
    })
  )
  render(<ChannelStatus />, { wrapper: Wrapper })

  expect(screen.getByText('Loading channel status...')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled()
  expect(
    screen.queryByText('No monitoring groups to display')
  ).not.toBeInTheDocument()
  await act(async () => {
    resolveRequest({ data: { success: true, data: groups } })
  })
  await screen.findByRole('heading', { name: 'OpenAI primary' })
  expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled()
  expect(
    screen.queryByText('Loading channel status...')
  ).not.toBeInTheDocument()
})

it('suggests signing in rather than configuring monitors when a visitor has no visible groups', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: [] } })
  render(<ChannelStatus />, { wrapper: Wrapper })

  expect(
    await screen.findByText('No monitoring groups to display')
  ).toBeVisible()
  expect(
    screen.getByText(
      'Sign in to check for monitoring groups available to your account.'
    )
  ).toBeVisible()
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  expect(
    screen.queryByText('Unable to load channel status')
  ).not.toBeInTheDocument()
})

it('does not reuse signed-in monitors for a visitor after sign-out', async () => {
  const viewer = { id: 12, username: 'viewer', group: 'default', role: 1 }
  useAuthStore.getState().auth.setUser(viewer)
  client.setQueryData(['pricing', viewer.id, viewer.group], {
    success: true,
    data: [],
    vendors: [],
  })
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce({ data: { success: true, data: groups } })
    .mockResolvedValueOnce({ data: { success: true, data: [] } })
  render(<ChannelStatus />, { wrapper: Wrapper })
  await screen.findByRole('heading', { name: 'OpenAI primary' })

  act(() => useAuthStore.getState().auth.reset())
  expect(
    screen.queryByRole('heading', { name: 'OpenAI primary' })
  ).not.toBeInTheDocument()
  expect(
    await screen.findByText('No monitoring groups to display')
  ).toBeVisible()
})

it('keeps a configured empty category visible without claiming monitoring is unconfigured', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [{ categoryName: 'Unavailable category', monitors: [] }],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })

  const category = await screen.findByRole('region', {
    name: 'Unavailable category',
  })
  expect(within(category).getByRole('status')).toHaveTextContent(
    'No monitoring data returned for this category. It may be empty or temporarily unavailable.'
  )
  expect(
    screen.queryByText('No monitoring groups to display')
  ).not.toBeInTheDocument()
  expect(screen.getByText('Showing 0 of 0 monitors')).toBeVisible()
})

it('loads the configured Kuma data directly on the full status page', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValue({ data: { success: true, data: groups } })
  const page = render(<ChannelStatus />, { wrapper: Wrapper })
  expect(
    await within(page.container).findByRole('heading', {
      name: 'OpenAI primary',
    })
  ).toBeVisible()
  expect(get).toHaveBeenCalledTimes(1)
  expect(get).toHaveBeenCalledWith('/api/uptime/status')
})

it('puts the page title, search, and refresh controls in the catalog-style header', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: groups },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })
  await screen.findByRole('heading', { name: 'OpenAI primary' })
  const title = screen.getByRole('heading', {
    level: 1,
    name: 'Channel status',
  })
  const header = title.closest('header')
  if (!header) throw new Error('Missing channel status header')
  expect(within(header).getByRole('button', { name: 'Refresh' })).toBeEnabled()
  const interval = within(header).getByText('Refreshes every 60 seconds')
  expect(interval).toBeVisible()
  expect(interval).toHaveAttribute('data-variant', 'outline')
  expect(interval).toHaveClass(
    'w-52',
    'min-h-7',
    'max-w-full',
    'whitespace-normal'
  )
  const search = within(header).getByRole('textbox', {
    name: 'Search monitors or groups',
  })
  const user = userEvent.setup()
  await user.type(search, 'OpenAI')
  await user.click(within(header).getByRole('button', { name: 'Clear search' }))
  expect(search).toHaveValue('')
})

it('keeps long category, monitor, and subgroup names readable by wrapping them', async () => {
  const category =
    'International-Production-Services-Asia-Pacific-Europe-North-America'
  const name =
    'Anthropic-Primary-Production-Upstream-Provider-Extended-Monitor-Name'
  const subgroup =
    'Regional-Cluster-With-An-Extended-Configured-Monitoring-Group-Name'
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: category,
          monitors: [{ name, group: subgroup, status: 1, uptime: 1 }],
        },
      ],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })

  await screen.findByRole('heading', { name })
  expect(screen.getByRole('heading', { level: 2, name: category })).toHaveClass(
    'wrap-anywhere'
  )
  expect(screen.getByRole('heading', { name })).toHaveClass('wrap-anywhere')
  const selector = screen.getByRole('combobox', { name: 'Select Model' })
  expect(selector).toHaveClass('min-w-0', 'w-full')
  expect(within(selector).getByTitle(name)).toHaveClass('truncate')
  expect(screen.getByText(subgroup)).toHaveClass('wrap-anywhere')
  expect(screen.getByRole('list')).toHaveClass(
    'grid-cols-1',
    'md:grid-cols-2',
    'lg:grid-cols-3',
    'xl:grid-cols-4',
    'gap-3',
    'sm:gap-4'
  )
})

it('aligns the two probe rows together and centers uptime across both rows', () => {
  const time = '2026-12-22T15:35:23Z'
  render(
    <MonitorGroupCard
      group={{
        name: 'Primary',
        monitors: [
          {
            ...groupedMonitors[0],
            uptime: 1,
            heartbeats: [{ status: 1, ping: 16049, time }],
          },
        ],
      }}
    />,
    { wrapper: Wrapper }
  )

  const [ping, checked, uptime] = screen.getAllByRole('definition')
  expect(ping).toHaveTextContent('16,049 ms')
  expect(checked.querySelector('time')).toHaveAttribute('datetime', time)
  expect(checked).toHaveTextContent(
    new Date(time).toLocaleString('en', {
      dateStyle: 'short',
      timeStyle: 'medium',
    })
  )
  for (const value of [ping, checked]) {
    expect(value.parentElement).toHaveClass(
      'col-start-1',
      '@min-[24rem]:grid-cols-[minmax(min-content,1fr)_auto]'
    )
    expect(value).toHaveClass('@min-[24rem]:text-end')
  }
  expect(uptime).toHaveTextContent('100.00%')
  expect(uptime).toHaveClass('whitespace-nowrap')
  expect(uptime.parentElement).toHaveClass(
    'row-span-2',
    'items-center',
    'justify-center'
  )
})

it('shows the monitor count even when a card contains only one monitor', () => {
  render(
    <MonitorGroupCard
      group={{ name: 'Primary', monitors: [groupedMonitors[0]] }}
    />,
    { wrapper: Wrapper }
  )
  expect(screen.getByText('1 monitors')).toBeVisible()
})

it('refreshes the full page directly without an overview subscriber', async () => {
  const get = vi
    .spyOn(api, 'get')
    .mockResolvedValueOnce({ data: { success: true, data: groups } })
    .mockResolvedValueOnce({
      data: {
        success: true,
        data: [
          {
            categoryName: 'Recovered',
            monitors: [{ name: 'Recovered primary', status: 1, uptime: 1 }],
          },
        ],
      },
    })
  const user = userEvent.setup()
  const page = render(<ChannelStatus />, { wrapper: Wrapper })
  await within(page.container).findByRole('heading', { name: 'OpenAI primary' })
  await user.click(
    within(page.container).getByRole('button', { name: 'Refresh' })
  )
  expect(
    await within(page.container).findByRole('heading', {
      name: 'Recovered primary',
    })
  ).toBeVisible()
  expect(get).toHaveBeenCalledTimes(2)
  expect(get).toHaveBeenLastCalledWith('/api/uptime/status')
})

it('updates numeric formatting when interface languages change and tolerates an invalid locale', async () => {
  const heartbeat = { status: 1, time: '2026-10-13T01:02:03Z', ping: 1234.5 }
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'Production',
          monitors: [{ ...groups[0].monitors[0], heartbeats: [heartbeat] }],
        },
      ],
    },
  })
  const language = createInstance()
  await language.init({
    lng: 'en',
    fallbackLng: false,
    resources: {},
    interpolation: { escapeValue: false },
  })
  render(
    <I18nextProvider i18n={language}>
      <ChannelStatus />
    </I18nextProvider>,
    { wrapper: Wrapper }
  )
  await screen.findByRole('heading', { name: 'OpenAI primary' })

  const expected = [
    ['zhCN', '99.87%'],
    ['zhTW', '99.87%'],
    ['fr', '99,87 %'],
    ['ru', '99,87 %'],
    ['ja', '99.87%'],
    ['vi', '99,87%'],
    ['en', '99.87%'],
    [
      'invalid_locale',
      new Intl.NumberFormat(undefined, {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(0.9987),
    ],
  ]
  for (const [locale, uptime] of expected) {
    await act(async () => {
      await language.changeLanguage(locale)
    })
    expect(screen.getByText(uptime, { exact: true })).toBeVisible()
    expect(
      screen.getByRole('group', {
        name: 'Heartbeat history for OpenAI primary',
      })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: / · Operational$/ })
    ).toHaveAttribute('tabindex', '0')
  }
})

it('distinguishes unavailable uptime from a reported zero in the full page', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'Production',
          monitors: [
            {
              name: 'No uptime result',
              group: 'Unreported',
              status: -1,
              uptime: 0,
              uptimeAvailable: false,
            },
            {
              name: 'Reported outage',
              group: 'Outage',
              status: 0,
              uptime: 0,
              uptimeAvailable: true,
            },
          ],
        },
      ],
    },
  })
  const page = render(<ChannelStatus />, { wrapper: Wrapper })
  await within(page.container).findByRole('heading', {
    name: 'No uptime result',
  })
  const missing = within(page.container).getByRole('region', {
    name: 'No uptime result',
  })
  const outage = within(page.container).getByRole('region', {
    name: 'Reported outage',
  })
  expect(within(missing).queryByText('0.00%')).not.toBeInTheDocument()
  expect(within(missing).getAllByText('—')).toHaveLength(3)
  expect(within(outage).getByText('0.00%')).toBeVisible()
})

it('keeps missing and empty history neutral instead of inventing successful checks', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'Production',
          monitors: [
            { name: 'Legacy monitor', group: 'Legacy', status: 1, uptime: 1 },
            {
              name: 'Empty history',
              group: 'New',
              status: 1,
              uptime: 1,
              heartbeats: [],
            },
          ],
        },
      ],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })
  await screen.findByRole('heading', { name: 'Legacy monitor' })

  for (const name of ['Legacy monitor', 'Empty history']) {
    const history = screen.getByRole('group', {
      name: `Heartbeat history for ${name}`,
    })
    expect(within(history).queryByRole('button')).not.toBeInTheDocument()
    expect(history.querySelector('.bg-success')).not.toBeInTheDocument()
    expect(history.querySelector('[aria-hidden="true"]')).toHaveClass(
      'bg-muted'
    )
  }
  expect(screen.getAllByText('No heartbeat history available')).toHaveLength(2)
  expect(screen.getAllByText('Recent 0 checks')).toHaveLength(2)
  expect(screen.getAllByText('100.00%')).toHaveLength(2)
})

it('exposes real chronological check statuses and UTC timestamps through keyboard tooltips', async () => {
  const heartbeats: UptimeHeartbeat[] = [
    { status: 0, time: '2026-10-13T01:00:00Z', ping: 250 },
    { status: 1, time: '2026-10-13T01:01:00Z', ping: 0 },
    { status: 2, time: '2026-10-13T01:01:00Z' },
    { status: 3, time: '2026-10-13T01:03:00Z' },
    { status: -1, time: '2026-10-13T01:04:00Z', ping: -1 },
  ]
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'Production',
          monitors: [
            { name: 'Mixed history', status: -1, uptime: 0.8, heartbeats },
          ],
        },
      ],
    },
  })
  const user = userEvent.setup()
  render(<ChannelStatus />, { wrapper: Wrapper })
  const history = await screen.findByRole('group', {
    name: 'Heartbeat history for Mixed history',
  })
  const lastTime = new Date(heartbeats[4].time).toLocaleString('en', {
    dateStyle: 'short',
    timeStyle: 'medium',
  })
  expect(screen.getByText(lastTime)).toHaveAttribute(
    'datetime',
    heartbeats[4].time
  )
  const checks = within(history).getAllByRole('button')
  expect(checks).toHaveLength(5)
  const statuses = ['Down', 'Operational', 'Pending', 'Maintenance', 'Unknown']
  statuses.forEach((status, index) => {
    expect(checks[index]).toHaveAccessibleName(
      `${new Date(heartbeats[index].time).toLocaleString('en')} · ${status}`
    )
    expect(checks[index]).toHaveAttribute('tabindex', index === 4 ? '0' : '-1')
  })

  await user.click(screen.getByRole('img', { name: 'Unknown' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  screen.getByRole('combobox', { name: 'Select Model' }).focus()
  await user.tab()
  expect(checks[4]).toHaveFocus()
  let tooltip: HTMLElement | null = await screen.findByRole('tooltip')
  expect(tooltip).toHaveTextContent('Unknown')
  expect(checks[4]).toHaveAttribute('aria-describedby', tooltip.id)
  expect(tooltip.querySelector('time')).toHaveAttribute(
    'datetime',
    heartbeats[4].time
  )
  expect(within(tooltip).queryByText(/Response time:/)).not.toBeInTheDocument()

  await user.keyboard('{Home}')
  expect(checks[0]).toHaveFocus()
  await waitFor(() => expect(checks[0]).toHaveAccessibleDescription(/Down/))
  await user.keyboard('{ArrowRight}')
  expect(checks[1]).toHaveFocus()
  await waitFor(() =>
    expect(checks[1]).toHaveAccessibleDescription(/Response time: 0 ms/)
  )
  tooltip = screen
    .getByText('Response time: 0 ms')
    .closest<HTMLElement>('[role="tooltip"]')
  expect(tooltip).toHaveTextContent('Operational')
  expect(tooltip?.querySelector('time')).toHaveAttribute(
    'datetime',
    heartbeats[1].time
  )
  await user.keyboard('{ArrowRight}')
  expect(checks[2]).toHaveFocus()
  expect(checks[2]).toHaveAttribute('tabindex', '0')
  expect(checks[1]).toHaveAttribute('tabindex', '-1')
  await waitFor(() => expect(checks[2]).toHaveAccessibleDescription(/Pending/))

  await user.keyboard('{End}{ArrowLeft}')
  expect(checks[3]).toHaveFocus()
  await waitFor(() =>
    expect(checks[3]).toHaveAccessibleDescription(/Maintenance/)
  )
  await user.keyboard('{Escape}')
  await waitFor(() =>
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  )
})

it('shows only the latest 60 actual checks and retains chronological order', async () => {
  const heartbeats = Array.from({ length: 61 }, (_, index) => ({
    status: index === 0 ? 0 : 1,
    time: new Date(Date.UTC(2026, 9, 13, 0, index)).toISOString(),
  }))
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: 'Production',
          monitors: [
            { name: 'Long history', status: 1, uptime: 0.99, heartbeats },
          ],
        },
      ],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })

  const history = await screen.findByRole('group', {
    name: 'Heartbeat history for Long history',
  })
  const checks = within(history).getAllByRole('button')
  expect(checks).toHaveLength(60)
  expect(
    within(history).queryByRole('button', { name: / · Down$/ })
  ).not.toBeInTheDocument()
  expect(checks[0]).toHaveAccessibleName(
    `${new Date(heartbeats[1].time).toLocaleString('en')} · Operational`
  )
  expect(checks[59]).toHaveAccessibleName(
    `${new Date(heartbeats[60].time).toLocaleString('en')} · Operational`
  )
  expect(screen.getByText('Recent 60 checks')).toBeVisible()
})

it('preserves focus on a retained check when the rolling history advances and allows arrow navigation', async () => {
  const heartbeats = Array.from({ length: 61 }, (_, index) => ({
    status: 1,
    time: new Date(Date.UTC(2026, 9, 13, 0, index)).toISOString(),
    ping: 20,
  }))
  const user = userEvent.setup()
  const view = render(
    <HeartbeatHistory
      name='Rolling history'
      heartbeats={heartbeats.slice(0, 60)}
    />,
    { wrapper: Wrapper }
  )
  const name = `${new Date(heartbeats[29].time).toLocaleString('en')} · Operational`
  await user.click(screen.getByRole('button', { name }))
  expect(screen.getByRole('button', { name })).toHaveFocus()

  view.rerender(
    <HeartbeatHistory name='Rolling history' heartbeats={heartbeats.slice(1)} />
  )

  expect(screen.getByRole('button', { name })).toHaveFocus()
  await user.keyboard('{ArrowRight}')
  expect(
    screen.getByRole('button', {
      name: `${new Date(heartbeats[30].time).toLocaleString('en')} · Operational`,
    })
  ).toHaveFocus()
})

it('preserves same-name group cards and individual measurements within a vendor', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: [categoryWithGroups] },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })

  const category = await screen.findByRole('region', { name: 'Gateway routes' })
  expect(
    within(category).getByRole('heading', { name: 'Gateway routes', level: 2 })
  ).toBeVisible()
  expect(
    screen.queryByRole('heading', { name: 'Kuma display title' })
  ).not.toBeInTheDocument()
  const cards = within(category).getAllByRole('listitem')
  expect(cards).toHaveLength(2)
  expect(
    within(category).getAllByRole('heading', {
      name: 'Priority pool',
      level: 3,
    })
  ).toHaveLength(2)
  expect(within(cards[0]).getAllByRole('heading', { level: 4 })).toHaveLength(1)
  expect(
    within(cards[1]).getByRole('heading', { name: 'Region Gamma', level: 4 })
  ).toBeVisible()

  const alpha = within(cards[0]).getByRole('region', { name: 'Region Alpha' })
  expect(within(alpha).getByRole('img', { name: 'Operational' })).toBeVisible()
  expect(within(alpha).getByText('99.00%')).toBeVisible()
  expect(within(alpha).getAllByRole('definition')[0]).toHaveTextContent('42 ms')
  expect(
    within(alpha).getByRole('group', {
      name: 'Heartbeat history for Region Alpha',
    })
  ).toBeVisible()
  await userEvent.click(
    within(cards[0]).getByRole('combobox', { name: 'Select Model' })
  )
  await userEvent.click(screen.getByRole('option', { name: 'Region Beta' }))
  const beta = within(cards[0]).getByRole('region', { name: 'Region Beta' })
  expect(within(beta).getByRole('img', { name: 'Down' })).toBeVisible()
  expect(within(beta).getByText('40.00%')).toBeVisible()
  expect(within(beta).getAllByRole('definition')[0]).toHaveTextContent('150 ms')
  expect(
    within(beta).getByRole('group', {
      name: 'Heartbeat history for Region Beta',
    })
  ).toBeVisible()
  expect(within(cards[0]).getAllByText('24h uptime')).toHaveLength(1)
  expect(screen.getByText('Showing 3 of 3 monitors')).toBeVisible()
})

it('finds child monitors by their Kuma group name and filters their statuses without merging group cards', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { success: true, data: [categoryWithGroups] },
  })
  const user = userEvent.setup()
  render(<ChannelStatus />, { wrapper: Wrapper })
  const search = await screen.findByRole('textbox', {
    name: 'Search monitors or groups',
  })

  await user.type(search, '  PRIORITY POOL  ')
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(2)
  await user.click(screen.getByRole('combobox', { name: 'Filter by status' }))
  await user.click(screen.getByRole('option', { name: 'Down' }))
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
  expect(
    screen.getByRole('heading', { name: 'Priority pool', level: 3 })
  ).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'Region Beta', level: 4 })
  ).toBeVisible()
  expect(
    screen.queryByRole('heading', { name: 'Region Alpha' })
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: 'Region Gamma' })
  ).not.toBeInTheDocument()
  expect(screen.getByText('Showing 1 of 3 monitors')).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Reset filters' }))
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(2)
  expect(screen.getByText('Showing 3 of 3 monitors')).toBeVisible()
})

it('keeps configured empty Kuma groups and real category names instead of filtering response data by name', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          categoryName: '备用与区域线路',
          pageTitle: 'Public status dashboard',
          monitors: [],
          groups: [{ id: 8, name: 'Waiting for monitors', monitors: [] }],
        },
      ],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })

  const category = await screen.findByRole('list')
  expect(
    within(category).getByRole('heading', {
      name: 'Waiting for monitors',
      level: 3,
    })
  ).toBeVisible()
  expect(within(category).getAllByRole('listitem')).toHaveLength(1)
  expect(within(category).getByRole('status')).toHaveTextContent(
    'No monitors in this group'
  )
  expect(
    within(category).queryByRole('heading', { level: 4 })
  ).not.toBeInTheDocument()
  expect(
    screen.queryByText('No monitoring groups to display')
  ).not.toBeInTheDocument()
  expect(screen.getByText('Showing 0 of 0 monitors')).toBeVisible()
})

it('uses the catalog vendor for grouping and search while preserving the source and model icon overrides', async () => {
  client.removeQueries({ queryKey: ['pricing'] })
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/pricing') {
      return {
        data: {
          success: true,
          data: [
            { model_name: 'gpt-4o', vendor_id: 7 },
            { model_name: 'claude-sonnet-4', vendor_id: 7, icon: 'DeepSeek' },
          ],
          vendors: [{ id: 7, name: 'Custom vendor', icon: 'Claude' }],
        },
      }
    }
    return {
      data: {
        success: true,
        data: [
          {
            categoryName: 'East routes',
            monitors: [],
            groups: [
              {
                id: 1,
                name: 'Primary',
                monitors: [
                  { id: 1, name: 'gpt-4o', status: 1, uptime: 1 },
                  { id: 2, name: 'claude-sonnet-4', status: 1, uptime: 1 },
                ],
              },
            ],
          },
        ],
      },
    }
  })
  render(<ChannelStatus />, { wrapper: Wrapper })
  const vendorIcon = (await screen.findByTitle('Claude')).closest('svg')
  const section = screen.getByRole('region', { name: 'Custom vendor' })
  expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent(
    'Custom vendor'
  )
  expect(within(section).getByText(/East routes/)).toBeVisible()
  const search = screen.getByRole('textbox', {
    name: 'Search monitors or groups',
  })
  const user = userEvent.setup()
  await user.type(search, 'custom vendor')
  expect(
    within(section).getByRole('combobox', { name: 'Select Model' })
  ).toBeVisible()
  await user.clear(search)
  await user.type(search, 'east routes')
  expect(
    within(section).getByRole('combobox', { name: 'Select Model' })
  ).toBeVisible()
  expect(vendorIcon).toHaveAttribute('fill', 'currentColor')
  expect(vendorIcon?.parentElement).toHaveClass('text-foreground')
  expect(screen.queryByTitle('OpenAI')).not.toBeInTheDocument()
  expect(get.mock.calls.some(([url]) => url === '/api/pricing')).toBe(true)
  await userEvent.click(screen.getByRole('combobox', { name: 'Select Model' }))
  await userEvent.click(screen.getByRole('option', { name: 'claude-sonnet-4' }))
  expect(await screen.findByTitle('DeepSeek')).toBeInTheDocument()
})

it('keeps monitoring available when the optional catalog request fails', async () => {
  const redirect = vi.fn()
  client = createAppQueryClient(redirect)
  client.setDefaultOptions({ queries: { retry: false } })
  client.setQueryData(['status'], {})
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/pricing') {
      throw new AxiosError(
        'Catalog unavailable',
        'ERR_BAD_RESPONSE',
        undefined,
        undefined,
        {
          status: 500,
          statusText: 'Internal Server Error',
          data: {},
          headers: {},
          config: { headers: new AxiosHeaders() },
        }
      )
    }
    return { data: { success: true, data: groups } }
  })
  render(<ChannelStatus />, { wrapper: Wrapper })
  await waitFor(() =>
    expect(client.getQueryState(['pricing'])?.status).toBe('error')
  )
  expect(
    await screen.findByRole('heading', { name: 'OpenAI primary' })
  ).toBeVisible()
  expect(redirect).not.toHaveBeenCalled()
})

it('omits the affected-groups alert when a probe is down', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: [
        {
          ...categoryWithGroups,
          probes: [
            {
              monitorId: 1,
              routingGroup: 'east',
              model: 'shared-model',
              status: 1,
            },
            {
              monitorId: 2,
              routingGroup: 'west',
              model: 'shared-model',
              status: 0,
            },
            {
              monitorId: 3,
              routingGroup: 'unknown-route',
              model: 'other-model',
              status: -1,
            },
          ],
        },
      ],
    },
  })
  render(<ChannelStatus />, { wrapper: Wrapper })
  expect(
    await screen.findByRole('heading', { name: 'Gateway routes' })
  ).toBeVisible()
  expect(screen.queryByText('Affected groups')).not.toBeInTheDocument()
})
