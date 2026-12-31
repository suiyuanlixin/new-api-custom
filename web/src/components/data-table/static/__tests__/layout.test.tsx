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
import { expect, it } from 'vitest'

import {
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

import { StaticDataTable } from '../static-data-table'
import { staticDataTableClassNames } from '../static-data-table-classnames'

it('keeps compact headings on the readable label scale and aligns numeric headings to their values', () => {
  render(
    <StaticDataTable
      columns={[
        {
          id: 'name',
          header: 'Model',
          className: staticDataTableClassNames.compactHeaderCell,
        },
        {
          id: 'calls',
          header: 'Requests',
          className: staticDataTableClassNames.compactHeaderCellRight,
        },
      ]}
      data={[{ name: 'Example', calls: 1 }]}
    />
  )
  expect(screen.getByRole('columnheader', { name: 'Model' })).toHaveClass(
    'text-xs'
  )
  expect(screen.getByRole('columnheader', { name: 'Requests' })).toHaveClass(
    'text-xs',
    'text-right'
  )
})

it('distinguishes header, body and total by color while keeping horizontal scrolling inside the panel', () => {
  render(
    <StaticDataTable>
      <TableHeader>
        <TableRow>
          <TableHead>Model</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Example</TableCell>
        </TableRow>
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Total</TableCell>
        </TableRow>
      </TableFooter>
    </StaticDataTable>
  )
  const table = screen.getByRole('table')
  expect(table.closest('[data-slot=table-container]')).toHaveClass(
    'overflow-x-auto'
  )
  expect(table.closest('.rounded-tile')).not.toHaveClass('border')
  expect(screen.getByRole('columnheader').closest('thead')).toHaveClass(
    'bg-secondary'
  )
  expect(screen.getByText('Total').closest('tfoot')).toHaveClass('bg-secondary')
  for (const row of screen.getAllByRole('row')) {
    expect(row).not.toHaveClass('border-b')
  }
})

it('retains the empty cell for the full number of visible static columns', () => {
  render(
    <StaticDataTable
      columns={[
        { id: 'name', header: 'Model' },
        { id: 'status', header: 'Status' },
      ]}
      data={[]}
      emptyContent='No entries'
    />
  )
  expect(screen.getByText('No entries').closest('td')).toHaveAttribute(
    'colspan',
    '2'
  )
})
