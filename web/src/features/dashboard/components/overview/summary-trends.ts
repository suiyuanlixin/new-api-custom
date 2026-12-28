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

import type { QuotaDataItem } from '@/features/dashboard/types'
import dayjs from '@/lib/dayjs'

// The gateway reports whole-hour buckets. Calendar dates must be compared in
// local time because daylight-saving days can be shorter or longer than 24h.
export function getOverviewTrends(
  rows: QuotaDataItem[],
  now: number,
  days: number
) {
  const lastHour = Math.floor(now / 3600)
  const today = dayjs.unix(now).startOf('day')
  const hourly = Array<number>(24).fill(0)
  const usage = Array<number>(days).fill(0)
  const requests = Array<number>(days).fill(0)
  for (const row of rows) {
    const timestamp = Number(row.created_at)
    if (!Number.isFinite(timestamp) || timestamp > now) continue
    const quota = Number(row.quota) || 0
    const hour = Math.floor(timestamp / 3600) - lastHour + 23
    if (hour >= 0) hourly[hour] += quota
    const date = dayjs.unix(timestamp).startOf('day')
    const day = days - 1 - today.diff(date, 'day')
    if (day < 0 || day >= days) continue
    usage[day] += quota
    requests[day] += Number(row.count) || 0
  }
  return { hourly, usage, requests }
}
