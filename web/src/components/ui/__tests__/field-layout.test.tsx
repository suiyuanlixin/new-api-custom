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
import { expect, it } from 'vitest'

import { Badge } from '../badge'
import { Button } from '../button'
import { Combobox } from '../combobox'
import { FormItem } from '../form'
import { Input } from '../input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../select'
import { Tabs, TabsList, TabsTrigger } from '../tabs'
import { Toggle } from '../toggle'

it('reserves the pill for the entry action, not routine primary and secondary actions', () => {
  render(
    <>
      <Button shape='entry' render={<a href='/dashboard' />}>
        Open dashboard
      </Button>
      <Button>Save</Button>
      <Button variant='outline'>Cancel</Button>
      <Input aria-label='Name' />
      <Badge>Active</Badge>
    </>
  )
  const entry = screen.getByRole('button', { name: 'Open dashboard' })
  expect(entry).toHaveAttribute('href', '/dashboard')
  expect(entry).toHaveClass('rounded-full')
  expect(screen.getByText('Active')).toHaveClass('rounded-full')
  for (const control of [
    screen.getByRole('button', { name: 'Save' }),
    screen.getByRole('button', { name: 'Cancel' }),
    screen.getByRole('textbox'),
  ]) {
    expect(control).toHaveClass('rounded-control')
    expect(control).not.toHaveClass('rounded-full')
  }
})

it('carries the compact control corners through tab strips and the opened select', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Tabs defaultValue='all'>
        <TabsList aria-label='Scope'>
          <TabsTrigger value='all'>All</TabsTrigger>
          <TabsTrigger value='self'>Mine</TabsTrigger>
        </TabsList>
      </Tabs>
      <Select
        defaultValue='any'
        items={[
          { value: 'any', label: 'Any result' },
          { value: 'success', label: 'Success' },
        ]}
      >
        <SelectTrigger aria-label='Result'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='any'>Any result</SelectItem>
          <SelectItem value='success'>Success</SelectItem>
        </SelectContent>
      </Select>
    </>
  )
  await user.click(screen.getByRole('tab', { name: 'Mine' }))
  const trigger = screen.getByRole('combobox', { name: 'Result' })
  await user.click(trigger)
  const option = await screen.findByRole('option', { name: 'Success' })
  expect(screen.getByRole('tablist')).toHaveClass('rounded-control')
  expect(screen.getByRole('tab', { selected: true })).toHaveClass('rounded-row')
  expect(trigger).toHaveClass('rounded-control')
  expect(option.closest('[data-slot=select-content]')).toHaveClass(
    'rounded-control'
  )
  expect(option).toHaveClass('rounded-row')
  await user.click(option)
  expect(trigger).toHaveTextContent('Success')
})

it('does not animate toolbar action dimensions when a density preference is applied', () => {
  render(
    <>
      <Button>Filter</Button>
      <Toggle>Price mode</Toggle>
    </>
  )
  for (const action of screen.getAllByRole('button')) {
    expect(action).not.toHaveClass('transition-all')
  }
})

it.each([
  [undefined, 'h-8'],
  ['h-7', 'h-7'],
  ['h-9', 'h-9'],
] as const)(
  'aligns the searchable field border with an adjacent input (%s)',
  (height, expected) => {
    render(
      <>
        <Input aria-label='Name' className={height} />
        <Combobox aria-label='Provider' options={[]} className={height} />
      </>
    )
    const control = screen.getByRole('combobox', { name: 'Provider' })
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveClass(expected)
    expect(control.closest('[data-slot="input-group"]')).toHaveClass(expected)
    expect(control).toHaveClass('h-full')
  }
)

it.each([
  ['default', 'h-9'],
  ['sm', 'h-8'],
] as const)('respects a row height override on a %s select', (size, height) => {
  render(
    <Select>
      <SelectTrigger size={size} className={height} aria-label='Page size'>
        <SelectValue />
      </SelectTrigger>
    </Select>
  )
  const select = screen.getByRole('combobox', { name: 'Page size' })
  expect(select).toHaveClass(height)
  expect(select.className).not.toMatch(/data-\[size=[^\]]+\]:h-/)
})

it('keeps neighboring fields top-aligned when one has longer help text', () => {
  render(
    <div className='grid grid-cols-2'>
      <FormItem>
        <label htmlFor='name'>Name</label>
        <Input id='name' />
      </FormItem>
      <FormItem>
        <label htmlFor='url'>URL</label>
        <Input id='url' aria-describedby='url-help' />
        <p id='url-help'>Use the full address including its path.</p>
      </FormItem>
    </div>
  )
  for (const field of screen.getAllByRole('textbox')) {
    expect(field.closest('[data-slot="form-item"]')).toHaveClass(
      'content-start'
    )
  }
})
