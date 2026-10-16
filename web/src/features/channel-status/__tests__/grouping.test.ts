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
import { describe, expect, it } from 'vitest'

import type { UptimeGroupResult } from '@/features/dashboard/types'

import { getUptimeMonitorGroups } from '../grouping'

describe('monitor group ordering', () => {
  it('orders configured groups alphabetically while preserving equal-name groups', () => {
    const category: UptimeGroupResult = {
      categoryName: 'OpenAI',
      monitors: [],
      groups: [
        { id: 3, name: 'ChatGPT Pro', monitors: [] },
        { id: 2, name: 'ChatGPT Plus', monitors: [] },
        { id: 1, name: 'ChatGPT Plus', monitors: [] },
      ],
    }

    const groups = getUptimeMonitorGroups(category)

    expect(groups.map((group) => group.id)).toEqual([2, 1, 3])
    expect(category.groups?.map((group) => group.id)).toEqual([3, 2, 1])
  })

  it('orders legacy groups alphabetically and retains the first added monitor as the default', () => {
    const category: UptimeGroupResult = {
      categoryName: 'OpenAI',
      monitors: [
        { name: 'gpt-4', group: 'ChatGPT Pro', status: 1, uptime: 1 },
        { name: 'gpt-5', group: 'ChatGPT Plus', status: 1, uptime: 1 },
        { name: 'gpt-4.1', group: 'ChatGPT Plus', status: 0, uptime: 0.9 },
      ],
    }

    const groups = getUptimeMonitorGroups(category)

    expect(groups.map((group) => group.name)).toEqual([
      'ChatGPT Plus',
      'ChatGPT Pro',
    ])
    expect(groups[0].monitors.map((monitor) => monitor.name)).toEqual([
      'gpt-5',
      'gpt-4.1',
    ])
    expect(category.monitors[0].name).toBe('gpt-4')
  })

  it('preserves configured monitor order independently of alphabetical model options', () => {
    const category: UptimeGroupResult = {
      categoryName: 'OpenAI',
      monitors: [],
      groups: [
        {
          id: 1,
          name: 'ChatGPT Plus',
          monitors: [
            { id: 1, name: 'gpt-5', status: 1, uptime: 1 },
            { id: 2, name: 'gpt-4.1', status: 0, uptime: 0.9 },
          ],
        },
      ],
    }

    const groups = getUptimeMonitorGroups(category)

    expect(groups[0].monitors.map((monitor) => monitor.name)).toEqual([
      'gpt-5',
      'gpt-4.1',
    ])
  })
})
