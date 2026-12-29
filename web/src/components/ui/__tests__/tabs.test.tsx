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

import { Button } from '../button'
import { ButtonGroup } from '../button-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs'
import { ToggleGroup, ToggleGroupItem } from '../toggle-group'

it('separates adjacent choices in horizontal and vertical controls', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Tabs defaultValue='cards'>
        <TabsList>
          <TabsTrigger value='cards'>Cards</TabsTrigger>
          <TabsTrigger value='table'>Table</TabsTrigger>
        </TabsList>
      </Tabs>
      <ToggleGroup aria-label='View' defaultValue={['cards']}>
        <ToggleGroupItem value='cards'>Cards</ToggleGroupItem>
        <ToggleGroupItem value='table'>Table</ToggleGroupItem>
      </ToggleGroup>
      <ButtonGroup aria-label='Sort' orientation='vertical'>
        <Button aria-pressed>Ascending</Button>
        <Button>Descending</Button>
      </ButtonGroup>
    </>
  )
  expect(screen.getByRole('tablist')).toHaveClass('gap-1')
  expect(screen.getByRole('group', { name: 'View' })).toHaveAttribute(
    'data-spacing',
    '1'
  )
  const sort = screen.getByRole('group', { name: 'Sort' })
  expect(sort).toHaveClass('gap-1', 'flex-col')
  await user.hover(screen.getByRole('tab', { name: 'Table' }))
  expect(screen.getByRole('tab', { name: 'Cards' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
})

it('keeps page navigation on a wrapping panel and switches sections by keyboard', async () => {
  const user = userEvent.setup()
  render(
    <Tabs defaultValue='models'>
      <TabsList variant='panel' aria-label='Management'>
        <TabsTrigger value='models'>Models</TabsTrigger>
        <TabsTrigger value='vendors'>Vendors</TabsTrigger>
      </TabsList>
      <TabsContent value='models'>Model list</TabsContent>
      <TabsContent value='vendors'>Vendor list</TabsContent>
    </Tabs>
  )
  const tabs = screen.getByRole('tablist', { name: 'Management' })
  expect(tabs).toHaveClass('bg-card', 'rounded-panel', 'flex-wrap', 'w-full')
  await user.tab()
  await user.keyboard('{ArrowRight}{Enter}')
  expect(screen.getByRole('tab', { name: 'Vendors' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Vendor list')
})

it('moves through a vertical toggle group without changing the existing selection', async () => {
  const user = userEvent.setup()
  render(
    <ToggleGroup
      aria-label='Columns'
      orientation='vertical'
      multiple
      defaultValue={['model']}
    >
      <ToggleGroupItem value='model'>Model</ToggleGroupItem>
      <ToggleGroupItem value='vendor'>Vendor</ToggleGroupItem>
      <ToggleGroupItem disabled value='status'>
        Status
      </ToggleGroupItem>
    </ToggleGroup>
  )
  const model = screen.getByRole('button', { name: 'Model' })
  const vendor = screen.getByRole('button', { name: 'Vendor' })
  await user.tab()
  expect(model).toHaveFocus()
  await user.keyboard('{ArrowDown}')
  expect(vendor).toHaveFocus()
  expect(vendor).toHaveAttribute('aria-pressed', 'false')
  await user.keyboard(' ')
  await user.click(screen.getByRole('button', { name: 'Status' }))
  expect(model).toHaveAttribute('aria-pressed', 'true')
  expect(vendor).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Status' })).toHaveAttribute(
    'aria-pressed',
    'false'
  )
})
