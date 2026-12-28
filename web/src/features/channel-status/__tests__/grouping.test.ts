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

import { buildMonitorBoard } from '../grouping'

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

    const groups = buildMonitorBoard([category]).sections[0].cards.map(
      (card) => card.group
    )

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

    const groups = buildMonitorBoard([category]).sections[0].cards.map(
      (card) => card.group
    )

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

    const groups = buildMonitorBoard([category]).sections[0].cards.map(
      (card) => card.group
    )

    expect(groups[0].monitors.map((monitor) => monitor.name)).toEqual([
      'gpt-5',
      'gpt-4.1',
    ])
  })
})

describe('vendor sections', () => {
  it('splits mixed pools and groups the same vendor across sources without merging colliding Kuma IDs', () => {
    const monitors = ['gpt-z', 'claude', 'gpt-a', 'Private alias'].map(
      (name, i) => ({ id: i + 1, name, status: 1, uptime: 1 })
    )
    const sources: UptimeGroupResult[] = [
      {
        categoryName: 'East',
        monitors: [],
        groups: [{ id: 4, name: 'Primary', monitors }],
      },
      {
        categoryName: 'West',
        monitors: [],
        groups: [{ id: 4, name: 'Primary', monitors: [monitors[0]] }],
      },
    ]
    const models = ['gpt-z', 'claude', 'gpt-a'].map((name) => ({
      model_name: name,
      vendor_name: name === 'claude' ? 'Anthropic' : 'OpenAI',
    }))
    const { total, sections } = buildMonitorBoard(sources, models)
    expect(total).toBe(5)
    expect(sections.map((section) => section.name)).toEqual([
      'OpenAI',
      'Anthropic',
      'East',
    ])
    expect(
      sections[0].cards.map(({ source, group }) => [
        source,
        group.monitors.map((m) => m.name),
      ])
    ).toEqual([
      ['East', ['gpt-z', 'gpt-a']],
      ['West', ['gpt-z']],
    ])
    expect(sections[0].cards[0].key).not.toBe(sections[0].cards[1].key)
    expect(sections[1].cards[0].group.monitors).toEqual([monitors[1]])
    expect(sections[2].cards[0].group.monitors).toEqual([monitors[3]])
  })

  it('uses unambiguous source-local bindings for aliases, not probe freshness or an arbitrary model', () => {
    const alias = { id: 1, name: 'Custom monitor', status: 0, uptime: 0.8 }
    const binding = {
      monitorId: 1,
      routingGroup: 'default',
      model: 'gpt',
      status: -1,
    }
    const board = buildMonitorBoard(
      [
        {
          categoryName: 'Gateway',
          monitors: [],
          groups: [
            { name: 'Z pool', monitors: [alias] },
            { name: 'Anthropic', monitors: [{ ...alias, id: 2 }] },
          ],
          probes: [binding, { ...binding, routingGroup: 'premium' }],
        },
        {
          categoryName: 'Mixed pool',
          monitors: [alias],
          probes: [binding, { ...binding, model: 'claude' }],
        },
        { categoryName: 'Other source', monitors: [alias] },
      ],
      [
        { model_name: 'gpt', vendor_name: 'OpenAI' },
        { model_name: 'claude', vendor_name: 'Anthropic' },
      ],
      [
        { id: 1, name: 'OpenAI' },
        { id: 2, name: 'Anthropic' },
      ]
    )
    expect(board.sections.map((s) => s.name)).toEqual([
      'OpenAI',
      'Anthropic',
      'Mixed pool',
      'Other source',
    ])
    expect(board.sections[0].cards[0].group.monitors).toEqual([alias])
    expect(board.total).toBe(4)
    expect(board.statusCounts.get('0')).toBe(4)
  })

  it('keeps configured sources, legacy monitors, and empty groups when the catalog is unavailable', () => {
    const monitor = {
      name: 'Private alias',
      group: 'One',
      status: -1,
      uptime: 0,
    }
    const { total, sections } = buildMonitorBoard([
      { categoryName: 'OpenAI', monitors: [monitor] },
      {
        categoryName: 'openai',
        monitors: [],
        groups: [{ id: 2, name: 'Awaiting monitors', monitors: [] }],
      },
      { categoryName: 'Unreachable page', monitors: [] },
      { categoryName: 'OpenAI', monitors: [] },
    ])
    expect(total).toBe(1)
    expect(sections.map((s) => s.name)).toEqual(['OpenAI', 'Unreachable page'])
    expect(
      sections[0].cards.map(({ group }) => [group.name, group.monitors])
    ).toEqual([
      ['Awaiting monitors', []],
      ['One', [monitor]],
    ])
    expect(sections[0].emptySources).toEqual(['OpenAI'])
    expect(sections[1].cards).toHaveLength(0)
  })

  it('prefers the exact catalog model over a probe binding and retains configured vendor branding', () => {
    const exact = { id: 7, name: 'chat', status: 2, uptime: 0.75 }
    const alias = { id: 8, name: 'chat-copy', status: -1, uptime: 0 }
    const board = buildMonitorBoard(
      [
        {
          categoryName: 'Fallback',
          monitors: [exact, alias],
          probes: [
            {
              monitorId: 7,
              model: 'other',
              routingGroup: 'default',
              status: 1,
            },
          ],
        },
      ],
      [
        { model_name: 'chat', vendor_name: ' openai ' },
        { model_name: 'other', vendor_name: 'Anthropic' },
      ],
      [{ id: 1, name: 'OpenAI', icon: 'OpenAI' }]
    )
    expect(board.sections.map(({ name, icon }) => [name, icon])).toEqual([
      ['OpenAI', 'OpenAI'],
      ['Fallback', undefined],
    ])
    expect(board.sections[0].cards[0].group.monitors).toEqual([exact])
    expect(board.sections[1].cards[0].group.monitors).toEqual([alias])
    expect(Object.fromEntries(board.statusCounts)).toEqual({
      '2': 1,
      unknown: 1,
    })
  })
})
