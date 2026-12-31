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
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, assert, expect, it, vi } from 'vitest'

import { Table, TableHeader, TableRow, TableHead } from '@/components/ui/table'

import { DataTablePage } from '../../layout/data-table-page'
import { DataTableView } from '../data-table-view'

it('rounds a non-paginated page table at the visible edges after horizontal scrolling', () => {
  render(
    <Table pageHeader>
      <TableHeader>
        <TableRow>
          <TableHead>Node</TableHead>
        </TableRow>
      </TableHeader>
    </Table>
  )
  const table = screen.getByRole('table')
  const viewport = table.closest('[data-slot=table-container]')
  assert.isNotNull(viewport)
  Object.defineProperties(viewport, {
    clientWidth: { value: 400 },
    scrollWidth: { value: 650 },
    scrollLeft: { value: 50 },
  })
  fireEvent.scroll(viewport)
  expect(table.style.getPropertyValue('--table-crop-left')).toBe('50px')
  expect(table.style.getPropertyValue('--table-crop-right')).toBe('200px')
})

afterEach(() => {
  vi.restoreAllMocks()
})

function PageFixture(props: {
  fixed?: boolean
  cards?: boolean
  custom?: boolean
  filter?: boolean
  compact?: boolean
}) {
  const columns = [{ accessorKey: 'name' }, { accessorKey: 'actions' }]
  // oxlint-disable-next-line react/incompatible-library -- TanStack Table is the behavior under test.
  const table = useReactTable({
    columns,
    data: [
      { name: 'First', actions: 'Edit' },
      { name: 'Second', actions: 'Details' },
    ],
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
    initialState: { pagination: { pageIndex: 0, pageSize: 1 } },
  })
  let toolbar = props.custom ? <span>Filters</span> : undefined
  if (props.filter) {
    toolbar = (
      <input aria-label='Filter rows' onChange={() => table.setPageIndex(0)} />
    )
  }
  return (
    <DataTablePage
      table={table}
      columns={columns}
      fixedHeight={props.fixed}
      enableCardView={props.cards}
      compactPagination={props.compact}
      toolbar={toolbar}
      toolbarProps={{ searchPlaceholder: 'Search rows' }}
      paginationInFooter={false}
      pinnedColumns={[{ columnId: 'actions', side: 'right' }]}
    />
  )
}

it.each([true, false])(
  'keeps filters separate from the page table with custom toolbar %s',
  (custom) => {
    render(<PageFixture custom={custom} />)
    const filter = custom
      ? screen.getByText('Filters')
      : screen.getByPlaceholderText('Search rows')
    const panel = filter.closest('[data-slot=table-toolbar]')
    expect(panel).toHaveClass('bg-card', 'rounded-panel')
    const table = screen.getByRole('table')
    expect(panel).not.toContainElement(table)
    expect(table.closest('[data-slot=table-results]')).toHaveClass(
      'bg-card',
      'rounded-panel',
      'p-3',
      'md:p-3.5'
    )
    expect(table.closest('[data-slot=table-container]')).toHaveClass(
      'overflow-x-auto'
    )
    expect(table).toHaveAttribute('data-page-table')
    expect(screen.getByRole('cell', { name: 'Edit' })).toHaveClass(
      'sticky',
      'right-0'
    )
  }
)

it('tracks the two visible ends of a horizontally scrolled page table', async () => {
  render(<PageFixture />)
  const table = screen.getByRole('table')
  const viewport = table.closest<HTMLElement>('[data-slot=table-container]')
  assert.isNotNull(viewport)
  Object.defineProperties(viewport, {
    clientWidth: { value: 500 },
    scrollWidth: { value: 900 },
  })
  viewport.scrollLeft = 125
  fireEvent.scroll(viewport)
  await waitFor(() =>
    expect(table.style.getPropertyValue('--table-crop-left')).toBe('125px')
  )
  expect(table.style.getPropertyValue('--table-crop-right')).toBe('275px')
  expect(screen.getByRole('cell', { name: 'Edit' })).toHaveClass('right-0')
})

it('keeps the original header aligned below navigation and releases it at both ends while page scrolling', async () => {
  render(<PageFixture />)
  const table = screen.getByRole('table')
  const head = screen.getAllByRole('columnheader')[0].closest('thead')
  assert.isNotNull(head)
  let y = 20
  table.style.scrollMarginTop = '96px'
  vi.spyOn(table, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, y, 900, 400)
  )
  vi.spyOn(head, 'getBoundingClientRect').mockImplementation(() => {
    const shift = Number.parseFloat(head.style.translate.split(' ')[1]) || 0
    return new DOMRect(0, y + shift, 900, 40)
  })
  fireEvent.scroll(window)
  await waitFor(() => expect(head.getBoundingClientRect().top).toBe(96))
  y = -320
  fireEvent.scroll(window)
  await waitFor(() => expect(head.getBoundingClientRect().bottom).toBe(80))
  y = 160
  fireEvent.scroll(window)
  await waitFor(() => expect(head.getBoundingClientRect().top).toBe(160))
  expect(screen.getAllByRole('columnheader')).toHaveLength(2)
})

it.each([true, false])(
  'focuses offscreen results when paging with Enter in compact mode %s',
  async (compact) => {
    const user = userEvent.setup()
    render(<PageFixture compact={compact} />)
    const panel = screen.getByRole('table').closest('[data-slot=table-results]')
    assert.isNotNull(panel)
    expect(panel).not.toHaveClass('scroll-mt-(--page-sticky-top)')
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, -40, 900, 400)
    )
    const scroll = vi.fn()
    Object.defineProperty(panel, 'scrollIntoView', { value: scroll })
    screen.getByRole('button', { name: 'Go to next page' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('cell', { name: 'Second' })).toBeVisible()
    expect(panel).toHaveFocus()
    expect(panel).toHaveClass('focus-visible:ring-2')
    expect(scroll).toHaveBeenCalledWith({ block: 'start' })
    expect(screen.getByPlaceholderText('Search rows')).toBeVisible()
  }
)

it('returns focus to offscreen results after choosing a new page size and to the trigger when cancelled', async () => {
  const user = userEvent.setup()
  render(<PageFixture />)
  const panel = screen.getByRole('table').closest('[data-slot=table-results]')
  assert.isNotNull(panel)
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, -200, 900, 1200)
  )
  const scroll = vi.fn()
  Object.defineProperty(panel, 'scrollIntoView', { value: scroll })
  const trigger = screen.getByRole('combobox', { name: 'Rows per page' })
  await user.click(trigger)
  await user.click(await screen.findByRole('option', { name: '10' }))
  await waitFor(() =>
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  )
  await waitFor(() => expect(panel).toHaveFocus())
  expect(scroll).toHaveBeenCalledOnce()
  await user.click(trigger)
  await user.keyboard('{Escape}')
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(scroll).toHaveBeenCalledOnce()
})

it('keeps focus on the filter when typing resets pagination and the results start above the viewport', async () => {
  const user = userEvent.setup()
  render(<PageFixture filter />)
  const panel = screen.getByRole('table').closest('[data-slot=table-results]')
  assert.isNotNull(panel)
  const scroll = vi.fn()
  Object.defineProperty(panel, 'scrollIntoView', { value: scroll })
  await user.click(screen.getByRole('button', { name: 'Go to next page' }))
  expect(screen.getByRole('cell', { name: 'Second' })).toBeVisible()
  expect(panel).not.toHaveFocus()
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, -40, 900, 400)
  )
  const filter = screen.getByRole('textbox', { name: 'Filter rows' })
  await user.type(filter, 'f')
  expect(screen.getByRole('cell', { name: 'First' })).toBeVisible()
  expect(filter).toHaveFocus()
  expect(scroll).not.toHaveBeenCalled()
})

it('keeps fixed-height embeds on their own scroll surface', () => {
  render(<PageFixture fixed />)
  const table = screen.getByRole('table')
  expect(table).not.toHaveAttribute('data-page-table')
  const viewport = table.closest('[data-slot=table-container]')
  expect(viewport).toHaveClass('overflow-auto')
  expect(viewport?.className).not.toMatch(/scrollbar-gutter/)
  expect(screen.getAllByRole('columnheader')[0].closest('thead')).toHaveClass(
    'sticky',
    'top-0'
  )
})

it('keeps rounded scrolling inside fixed card results and outside the toolbar and pagination', () => {
  render(<PageFixture fixed cards />)
  const viewport = screen.getByText('First').closest('.overflow-y-auto')
  expect(viewport).toHaveClass('rounded-business', 'no-scrollbar')
  expect(viewport).not.toContainElement(
    screen.getByPlaceholderText('Search rows')
  )
  expect(viewport).not.toContainElement(
    screen.getByRole('button', { name: 'Go to next page' })
  )
})

it('uses standalone cards on a transparent grid until table mode is selected', async () => {
  const user = userEvent.setup()
  render(<PageFixture cards />)
  const card = screen.getByText('First').closest('[data-slot=data-table-card]')
  expect(card).toHaveClass('rounded-business')
  expect(card).not.toHaveClass('border')
  expect(card?.closest('[data-slot=table-results]')).not.toHaveClass('bg-card')
  await user.click(screen.getByRole('button', { name: 'Table view' }))
  expect(screen.getByRole('table')).toHaveAttribute('data-page-table')
})

function Fixture() {
  // oxlint-disable-next-line react/incompatible-library -- TanStack Table is the behavior under test.
  const table = useReactTable({
    columns: [{ accessorKey: 'name' }, { accessorKey: 'actions' }],
    data: [
      { name: 'Example', actions: 'Edit' },
      { name: 'Another', actions: 'Details' },
    ],
    initialState: { rowSelection: { 0: true, 1: true } },
    getCoreRowModel: getCoreRowModel(),
  })
  return (
    <DataTableView
      table={table}
      splitHeader
      tableBodyClassName='[&>tr]:h-14'
      pinnedColumns={[{ columnId: 'actions', side: 'right' }]}
    />
  )
}

it('separates adjacent selected rows in a scrollable table without overriding its row height', () => {
  render(<Fixture />)
  const table = screen.getByRole('table')
  expect(table).toHaveClass('border-separate', 'border-spacing-y-1')
  const viewport = table.closest<HTMLElement>('.overflow-auto')
  assert.isNotNull(viewport)
  Object.defineProperties(viewport, {
    clientWidth: { value: 360 },
    scrollWidth: { value: 852 },
    scrollLeft: { value: 180 },
  })
  fireEvent.scroll(viewport)
  expect(table.style.getPropertyValue('--table-crop-left')).toBe('180px')
  expect(table.style.getPropertyValue('--table-crop-right')).toBe('312px')
  expect(table.querySelector('tbody')).toHaveClass('[&>tr]:h-14')
  for (const name of ['Example', 'Another']) {
    expect(screen.getByRole('cell', { name }).closest('tr')).toHaveAttribute(
      'data-state',
      'selected'
    )
  }
})

it('pins actions above scrolling rows without painting a separate strip over row states', () => {
  render(<Fixture />)
  const action = screen.getByRole('cell', { name: 'Edit' })
  expect(action).toHaveClass('sticky', 'right-0', 'bg-inherit')
  expect(action.closest('tr')).toHaveClass('bg-inherit')
  expect(action.closest('tbody')).toHaveClass('bg-(--table-row)')
  expect(screen.getAllByRole('columnheader')[0].closest('thead')).toHaveClass(
    'sticky',
    'top-0',
    'z-20'
  )
  expect(screen.getAllByRole('columnheader')[1]).toHaveClass(
    'sticky',
    'right-0'
  )
})
