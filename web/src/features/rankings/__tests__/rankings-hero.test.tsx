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
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { RankingsHero } from '../components/rankings-hero'

describe('rankings header', () => {
  it('keeps the period selector inside the catalog heading panel and allows wrapping on narrow screens', () => {
    render(<RankingsHero period='week' onPeriodChange={vi.fn()} />)

    const heading = screen.getByRole('heading', { level: 1, name: 'Rankings' })
    expect(heading).toHaveClass('text-2xl', 'sm:text-3xl', 'wrap-anywhere')
    expect(heading.closest('[data-slot=card]')).toHaveClass(
      'rounded-hero',
      'shadow-panel',
      'p-4',
      'md:p-6',
      'lg:flex-row'
    )

    const periods = screen.getByRole('tablist', { name: 'Period' })
    expect(heading.closest('[data-slot=card]')).toContainElement(periods)
    expect(periods).toHaveClass(
      'w-fit',
      'max-w-full',
      'flex-wrap',
      'rounded-xl',
      'p-1'
    )
    expect(within(periods).getByRole('tab', { selected: true })).toHaveClass(
      'rounded-control',
      'max-sm:min-h-11',
      'whitespace-normal'
    )
    expect(periods).toHaveClass('group-data-horizontal/tabs:h-auto')
    expect(periods).not.toHaveClass('border-b')
    expect(within(periods).getAllByRole('tab')).toHaveLength(4)
    expect(within(periods).getByRole('tab', { selected: true })).toHaveClass(
      'data-active:bg-accent'
    )
    expect(
      within(periods).getByRole('tab', { selected: true })
    ).toHaveTextContent('Last 7 days')
  })

  it('requests the clicked period and keeps the selected period active when clicked again', async () => {
    const user = userEvent.setup()
    const onPeriodChange = vi.fn()
    const { rerender } = render(
      <RankingsHero period='week' onPeriodChange={onPeriodChange} />
    )

    await user.click(screen.getByRole('tab', { name: 'Last 30 days' }))
    expect(onPeriodChange).toHaveBeenCalledWith('month')
    rerender(<RankingsHero period='month' onPeriodChange={onPeriodChange} />)
    expect(screen.getByRole('tab', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(screen.getByRole('tab', { name: 'Last 7 days' })).toHaveAttribute(
      'aria-selected',
      'false'
    )

    await user.click(screen.getByRole('tab', { name: 'Last 30 days' }))
    expect(onPeriodChange).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(
      'Last 30 days'
    )
  })

  it('focuses periods with arrow and boundary keys and selects them with Enter or Space', async () => {
    const user = userEvent.setup()
    const onPeriodChange = vi.fn()
    render(<RankingsHero period='week' onPeriodChange={onPeriodChange} />)

    await user.tab()
    expect(screen.getByRole('tab', { name: 'Last 7 days' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Last 30 days' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onPeriodChange).toHaveBeenLastCalledWith('month')
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Last 365 days' })).toHaveFocus()
    await user.keyboard(' ')
    expect(onPeriodChange).toHaveBeenLastCalledWith('year')
    await user.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Last 24 hours' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onPeriodChange).toHaveBeenLastCalledWith('today')
  })
})
