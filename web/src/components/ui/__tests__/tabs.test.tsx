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

import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs'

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
