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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { assert, expect, it } from 'vitest'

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

it('leaves the area behind rounded headings and totals transparent', () => {
  const styles = readFileSync(
    resolve(import.meta.dirname, '../../../../styles/data-table.css'),
    'utf8'
  )
  render(<style>{styles}</style>)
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
  const heading = screen.getByRole('columnheader')
  const total = screen.getByText('Total')
  expect(heading.closest('thead')).toHaveClass('bg-transparent')
  expect(total.closest('tfoot')).toHaveClass('bg-transparent')
  expect(getComputedStyle(heading).background).toBe('var(--table-header)')
  expect(getComputedStyle(total).background).toBe('var(--table-header)')
  for (const row of screen.getAllByRole('row')) {
    expect(getComputedStyle(row).clipPath).toContain('round')
    expect(row).not.toHaveClass('border-b')
  }
})

it.each([true, false])(
  'rounds the visible edges of a wide table when its own scroll container is enabled: %s',
  (withContainer) => {
    const ref = createRef<HTMLTableElement>()
    render(
      <StaticDataTable
        className={withContainer ? undefined : 'overflow-x-auto'}
        tableProps={{ withContainer, ref }}
        tableClassName='min-w-[760px]'
        columns={[{ id: 'name', header: 'Group name' }]}
        data={[{ name: 'default' }]}
      />
    )
    const table = screen.getByRole('table')
    expect(ref.current).toBe(table)
    const viewport = table.parentElement
    assert.isNotNull(viewport)
    Object.defineProperties(viewport, {
      clientWidth: { value: 294 },
      scrollWidth: { value: 760 },
    })
    for (const [left, right] of [
      [0, 466],
      [233, 233],
      [466, 0],
    ]) {
      fireEvent.scroll(viewport, { target: { scrollLeft: left } })
      expect(table.style.getPropertyValue('--table-crop-left')).toBe(
        `${left}px`
      )
      expect(table.style.getPropertyValue('--table-crop-right')).toBe(
        `${right}px`
      )
    }
    expect(table).not.toHaveAttribute('data-page-table')
    expect(table).not.toHaveAttribute('data-scroll-table')
  }
)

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
