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
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'

import type { UptimeGroupResult } from '@/features/dashboard/types'

import { MonitorGroups } from '../components/monitor-groups'
import { buildMonitorBoard } from '../grouping'

const categories: UptimeGroupResult[] = [
  {
    categoryName: 'OpenAI',
    monitors: [],
    groups: [
      {
        id: 1,
        name: 'Pro',
        monitors: [
          { id: 1, name: 'OpenAI first', status: 1, uptime: 1 },
          { id: 2, name: 'OpenAI second', status: 0, uptime: 0.5 },
        ],
      },
    ],
  },
  {
    categoryName: 'Anthropic',
    monitors: [],
    groups: [
      {
        id: 1,
        name: 'Pro',
        monitors: [
          { id: 1, name: 'Anthropic first', status: 1, uptime: 1 },
          { id: 2, name: 'Anthropic second', status: 0, uptime: 0.5 },
        ],
      },
    ],
  },
]

it('keeps each category selection when refresh reverses categories with matching Kuma IDs', async () => {
  const user = userEvent.setup()
  const props = {
    board: buildMonitorBoard(categories),
    search: '',
    status: 'all',
    onReset: () => {},
  }
  const view = render(<MonitorGroups {...props} />)
  const openAI = within(screen.getByRole('region', { name: 'OpenAI first' }))
  await user.click(openAI.getByRole('combobox', { name: 'Select Model' }))
  await user.click(screen.getByRole('option', { name: 'OpenAI second' }))

  view.rerender(
    <MonitorGroups
      {...props}
      board={buildMonitorBoard([categories[1], categories[0]])}
    />
  )

  expect(
    within(screen.getByRole('region', { name: 'OpenAI second' })).getByRole(
      'combobox'
    )
  ).toHaveTextContent('OpenAI second')
  expect(
    within(screen.getByRole('region', { name: 'Anthropic first' })).getByRole(
      'combobox'
    )
  ).toHaveTextContent('Anthropic first')
})

it('restores the explicitly selected model after filtering out its entire group', async () => {
  const user = userEvent.setup()
  const props = {
    board: buildMonitorBoard([categories[0]]),
    search: '',
    status: 'all',
    onReset: () => {},
  }
  const view = render(<MonitorGroups {...props} />)
  await user.click(screen.getByRole('combobox', { name: 'Select Model' }))
  await user.click(screen.getByRole('option', { name: 'OpenAI second' }))

  view.rerender(<MonitorGroups {...props} status='3' />)
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  expect(screen.getByText('No matching monitors')).toBeVisible()
  view.rerender(<MonitorGroups {...props} />)

  expect(
    screen.getByRole('combobox', { name: 'Select Model' })
  ).toHaveTextContent('OpenAI second')
  expect(screen.getByRole('region', { name: 'OpenAI second' })).toBeVisible()
})

it('keeps a legacy model selected from filtered results after clearing the search', async () => {
  const user = userEvent.setup()
  const legacy: UptimeGroupResult[] = [
    {
      categoryName: 'Legacy',
      monitors: [
        { name: 'Default model', status: 1, uptime: 1 },
        { name: 'Candidate alpha', status: 1, uptime: 1 },
        { name: 'Candidate beta', status: 0, uptime: 0.5 },
      ],
    },
  ]
  const props = {
    board: buildMonitorBoard(legacy),
    search: 'Candidate',
    status: 'all',
    onReset: () => {},
  }
  const view = render(<MonitorGroups {...props} />)
  await user.click(screen.getByRole('combobox', { name: 'Select Model' }))
  await user.click(screen.getByRole('option', { name: 'Candidate beta' }))

  view.rerender(<MonitorGroups {...props} search='' />)

  expect(
    screen.getByRole('combobox', { name: 'Select Model' })
  ).toHaveTextContent('Candidate beta')
  expect(screen.getByRole('region', { name: 'Candidate beta' })).toBeVisible()
})

it('keeps selections separate for same-name Kuma groups with missing IDs', async () => {
  const user = userEvent.setup()
  const groups = ['East', 'West'].map((region) => ({
    id: 0,
    name: 'Primary',
    monitors: [1, 2].map((id) => ({
      id,
      name: `${region} ${id}`,
      status: 1,
      uptime: 1,
    })),
  }))
  render(
    <MonitorGroups
      board={buildMonitorBoard([
        { categoryName: 'Vendor', monitors: [], groups },
      ])}
      search=''
      status='all'
      onReset={() => {}}
    />
  )
  const [east, west] = screen.getAllByRole('combobox')
  await user.click(east)
  await user.click(screen.getByRole('option', { name: 'East 2' }))
  expect(east).toHaveTextContent('East 2')
  expect(west).toHaveTextContent('West 1')
})

it('carries the selection into its vendor when the catalog arrives and keeps the split cards independent', async () => {
  const user = userEvent.setup()
  const monitors = ['A1', 'B1', 'A2', 'B2'].map((name, id) => ({
    name,
    id,
    status: 1,
    uptime: 1,
  }))
  const source = [{ categoryName: 'East', monitors }]
  const props = { search: '', status: 'all', onReset: () => {} }
  const view = render(
    <MonitorGroups {...props} board={buildMonitorBoard(source)} />
  )
  await user.click(screen.getByRole('combobox'))
  await user.click(screen.getByRole('option', { name: 'B2' }))

  const catalog = monitors.map(({ name }) => ({
    model_name: name,
    vendor_name: name[0],
  }))
  view.rerender(
    <MonitorGroups {...props} board={buildMonitorBoard(source, catalog)} />
  )
  const first = within(screen.getByRole('region', { name: 'A' }))
  const second = within(screen.getByRole('region', { name: 'B' }))
  expect(first.getByRole('combobox')).toHaveTextContent('A1')
  expect(second.getByRole('combobox')).toHaveTextContent('B2')

  await user.click(first.getByRole('combobox'))
  await user.click(screen.getByRole('option', { name: 'A2' }))
  expect(first.getByRole('combobox')).toHaveTextContent('A2')
  expect(second.getByRole('combobox')).toHaveTextContent('B2')
})

it('uses configured icons when switching models and preserves catalog sizing', async () => {
  const user = userEvent.setup()
  render(
    <MonitorGroups
      board={buildMonitorBoard(
        [
          {
            categoryName: 'Mixed routes',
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
        [
          { model_name: 'gpt-4o', vendor_icon: 'OpenAI' },
          { model_name: 'claude-sonnet-4', vendor_icon: 'Claude' },
        ]
      )}
      search=''
      status='all'
      onReset={() => {}}
    />
  )
  const icon = (await screen.findByTitle('OpenAI')).closest('svg')
  expect(icon).toHaveAttribute('width', '28')
  expect(icon?.parentElement).toHaveClass(
    'size-10',
    '[&_svg]:size-7!',
    '[&_img]:size-7!'
  )
  await user.click(screen.getByRole('combobox', { name: 'Select Model' }))
  await user.click(screen.getByRole('option', { name: 'claude-sonnet-4' }))
  expect(await screen.findByTitle('Claude')).toBeInTheDocument()
  expect(screen.queryByTitle('OpenAI')).not.toBeInTheDocument()
})

it('uses the configured vendor icon for categories whose monitor names are not catalog model IDs', async () => {
  render(
    <MonitorGroups
      board={buildMonitorBoard(
        [categories[0]],
        [],
        [{ id: 1, name: 'OpenAI', icon: 'DeepSeek' }]
      )}
      search=''
      status='all'
      onReset={() => {}}
    />
  )
  expect(await screen.findByTitle('DeepSeek')).toBeInTheDocument()
})

it('does not infer a built-in provider icon when no catalog icon is configured', () => {
  render(
    <MonitorGroups
      board={buildMonitorBoard([categories[0]])}
      search=''
      status='all'
      onReset={() => {}}
    />
  )
  expect(screen.queryByTitle('OpenAI')).not.toBeInTheDocument()
  expect(screen.getByText('O')).toBeVisible()
})
