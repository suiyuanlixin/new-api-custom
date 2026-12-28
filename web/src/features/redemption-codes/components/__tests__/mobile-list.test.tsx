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
import { getCoreRowModel, useReactTable } from '@tanstack/react-table'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import type { Redemption } from '../../types'
import { RedemptionsMobileList } from '../redemptions-mobile-list'
import { RedemptionsProvider } from '../redemptions-provider'

const sample: Redemption = {
  id: 1,
  user_id: 1,
  name: 'Sample',
  key: 'example1-private-example2',
  status: 1,
  quota: 100,
  created_time: 1,
  redeemed_time: 0,
  expired_time: 0,
  used_user_id: 0,
}

function Fixture(props: { rows: Redemption[]; loading?: boolean }) {
  const table = useReactTable({
    columns: [{ accessorKey: 'name' }],
    data: props.rows,
    getCoreRowModel: getCoreRowModel(),
  })
  return (
    <RedemptionsProvider>
      <RedemptionsMobileList table={table} isLoading={!!props.loading} />
    </RedemptionsProvider>
  )
}

it('keeps a disabled code distinct and masks its middle characters on mobile', () => {
  render(<Fixture rows={[{ ...sample, status: 2 }]} />)
  const row = screen.getByText('Sample').closest('[data-slot=redemption-row]')
  expect(row).toHaveClass(
    'rounded-row',
    '[--data-table-card-bg:var(--table-disabled)]'
  )
  expect(screen.getByText('Disabled')).toBeVisible()
  expect(screen.getByText('example1******example2')).toBeVisible()
  expect(screen.queryByText(sample.key)).not.toBeInTheDocument()
})

it('replaces loading rows with a borderless empty state when the page has no codes', () => {
  const { rerender } = render(<Fixture rows={[sample]} loading />)
  expect(screen.queryByText('Sample')).not.toBeInTheDocument()
  rerender(<Fixture rows={[]} />)
  const empty = screen.getByText('No Redemption Codes Found')
  expect(empty.closest('.rounded-row')).toHaveClass('bg-muted')
})
