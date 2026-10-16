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
    groups: categories,
    search: '',
    status: 'all',
    onReset: () => {},
  }
  const view = render(<MonitorGroups {...props} />)
  const openAI = within(screen.getByRole('region', { name: 'OpenAI' }))
  await user.click(openAI.getByRole('combobox', { name: 'Select Model' }))
  await user.click(screen.getByRole('option', { name: 'OpenAI second' }))

  view.rerender(
    <MonitorGroups {...props} groups={[categories[1], categories[0]]} />
  )

  expect(
    within(screen.getByRole('region', { name: 'OpenAI' })).getByRole('combobox')
  ).toHaveTextContent('OpenAI second')
  expect(
    within(screen.getByRole('region', { name: 'Anthropic' })).getByRole(
      'combobox'
    )
  ).toHaveTextContent('Anthropic first')
})

it('restores the explicitly selected model after filtering out its entire group', async () => {
  const user = userEvent.setup()
  const props = {
    groups: [categories[0]],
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
    groups: legacy,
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
