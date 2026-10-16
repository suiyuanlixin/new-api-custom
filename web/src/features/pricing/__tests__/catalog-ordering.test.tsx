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
import { describe, expect, it, vi } from 'vitest'

import {
  PricingSidebar,
  type PricingSidebarProps,
} from '../components/pricing-sidebar'
import { sortModels } from '../lib/filters'
import type { PricingModel } from '../types'

function catalogSidebarProps(): PricingSidebarProps {
  return {
    quotaTypeFilter: 'all',
    endpointTypeFilter: 'all',
    vendorFilter: 'all',
    groupFilter: 'all',
    tagFilter: 'all',
    onQuotaTypeChange: vi.fn(),
    onEndpointTypeChange: vi.fn(),
    onVendorChange: vi.fn(),
    onGroupChange: vi.fn(),
    onTagChange: vi.fn(),
    vendors: [
      { id: 1, name: 'OpenAI' },
      { id: 2, name: 'Google' },
      { id: 3, name: 'Anthropic' },
    ],
    groups: ['ChatGPT Pro', 'ChatGPT Plus'],
    tags: [],
    models: ['OpenAI', 'Google', 'Anthropic'].map((vendor, index) => ({
      id: index,
      model_name: `${vendor}-model`,
      vendor_name: vendor,
      quota_type: 0,
      model_ratio: 1,
      completion_ratio: 1,
      enable_groups: [],
    })),
    hasActiveFilters: false,
    onClearFilters: vi.fn(),
  }
}

describe('catalog name ordering', () => {
  it('orders visible vendors alphabetically regardless of API order', () => {
    const props = catalogSidebarProps()

    render(<PricingSidebar {...props} />)

    expect(
      screen.getAllByRole('button', {
        name: /^(Anthropic|Google|OpenAI)\s*1$/,
      })
    ).toEqual([
      screen.getByRole('button', { name: /^Anthropic\s*1$/ }),
      screen.getByRole('button', { name: /^Google\s*1$/ }),
      screen.getByRole('button', { name: /^OpenAI\s*1$/ }),
    ])
    expect(props.vendors.map((vendor) => vendor.name)).toEqual([
      'OpenAI',
      'Google',
      'Anthropic',
    ])
  })

  it('orders group names alphabetically without changing the supplied order', () => {
    const props = catalogSidebarProps()

    render(<PricingSidebar {...props} />)

    expect(
      screen.getAllByRole('button', { name: /^ChatGPT (Plus|Pro)$/ })
    ).toEqual([
      screen.getByRole('button', { name: 'ChatGPT Plus' }),
      screen.getByRole('button', { name: 'ChatGPT Pro' }),
    ])
    expect(props.groups).toEqual(['ChatGPT Pro', 'ChatGPT Plus'])
  })

  it('keeps model name sorting lexicographic for model versions and case', () => {
    const models: PricingModel[] = [
      'GPT-4',
      'gpt-2',
      'claude-sonnet-4',
      'gpt-10',
    ].map((name, index) => ({
      id: index,
      model_name: name,
      quota_type: 0,
      model_ratio: 1,
      completion_ratio: 1,
      enable_groups: [],
    }))

    const sorted = sortModels(models, 'name')

    expect(sorted.map((model) => model.model_name)).toEqual([
      'claude-sonnet-4',
      'gpt-10',
      'gpt-2',
      'GPT-4',
    ])
    expect(models[0].model_name).toBe('GPT-4')
  })
})
