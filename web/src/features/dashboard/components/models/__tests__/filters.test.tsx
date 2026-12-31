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
import { beforeEach, expect, it, onTestFinished, vi } from 'vitest'

import { ModelsFilter } from '../models-filter-dialog'

beforeEach(() => {
  if (typeof HTMLElement.prototype.getAnimations === 'function') return
  HTMLElement.prototype.getAnimations = () => []
  onTestFinished(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations')
  })
})

async function openFilters(hours: number) {
  const user = userEvent.setup()
  const start = new Date('2026-01-01T00:00:00')
  render(
    <ModelsFilter
      preferences={{
        consumptionDistributionChart: 'bar',
        modelAnalyticsChart: 'trend',
        defaultTimeRangeDays: 7,
        defaultTimeGranularity: 'day',
      }}
      currentFilters={{
        start_timestamp: start,
        end_timestamp: new Date(start.getTime() + hours * 3_600_000),
        time_granularity: 'day',
      }}
      onFilterChange={vi.fn()}
      onReset={vi.fn()}
    />
  )
  await user.click(screen.getByRole('button', { name: 'Filter' }))
  const dialog = within(await screen.findByRole('dialog'))
  return { user, dialog }
}

it('leaves all presets unselected for a 6-day 18-hour manual range', async () => {
  const { dialog } = await openFilters(162)
  expect(dialog.queryByRole('button', { pressed: true })).toBeNull()
})

it('selects exactly seven days and distinguishes date, time and clear controls for each bound', async () => {
  const { user, dialog } = await openFilters(168)
  const preset = dialog.getByRole('button', { name: '7 Days' })
  expect(preset).toHaveAttribute('aria-pressed', 'true')
  expect(
    dialog.getByRole('combobox', { name: 'Time Granularity' })
  ).toBeEnabled()
  for (const bound of ['Start Time', 'End Time']) {
    expect(dialog.getByLabelText(bound, { selector: 'button' })).toBeEnabled()
    expect(dialog.getByLabelText(bound, { selector: 'input' })).toBeEnabled()
    expect(dialog.getByRole('button', { name: `Clear ${bound}` })).toBeEnabled()
  }
  await user.click(dialog.getByRole('button', { name: 'Clear End Time' }))
  expect(
    dialog.getByLabelText('Start Time', { selector: 'input' })
  ).toBeEnabled()
  expect(
    dialog.getByLabelText('End Time', { selector: 'input' })
  ).toBeDisabled()
  expect(preset).toHaveAttribute('aria-pressed', 'false')
})
