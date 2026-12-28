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

import { expect, test } from 'vitest'

import { getOverviewTrends } from '../summary-trends'

test('aggregates the last 24 hourly buckets independently of the seven local calendar dates', () => {
  const now = new Date(2026, 0, 2, 12, 30).getTime() / 1000
  const hour = Math.floor(now / 3600) * 3600
  const rows = [
    { created_at: hour, quota: 5, count: 2 },
    { created_at: hour, quota: 1, count: 1 },
    { created_at: now - 24 * 3600 - 1800, quota: 3, count: 4 },
    { created_at: now - 6 * 86400, quota: 2, count: 1 },
    { created_at: now - 7 * 86400, quota: 7, count: 10 },
    { created_at: now + 3600, quota: 9, count: 11 },
  ]
  const result = getOverviewTrends(rows, now, 7)
  expect(result.usage).toEqual([2, 0, 0, 0, 0, 3, 6])
  expect(result.requests).toEqual([1, 0, 0, 0, 0, 4, 3])
  expect(result.hourly).toHaveLength(24)
  expect(result.hourly.at(-1)).toBe(6)
  expect(result.hourly.reduce((a, b) => a + b, 0)).toBe(6)
})

test('a restricted history never pads earlier days outside its available window', () => {
  const now = new Date(2026, 0, 2, 1).getTime() / 1000
  const result = getOverviewTrends(
    [{ created_at: now - 8 * 3600, count: 1, quota: 3 }],
    now,
    1
  )
  expect(result.usage).toEqual([0])
  expect(result.hourly).toContain(3)
})
