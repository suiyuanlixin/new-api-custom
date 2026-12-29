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

For commercial licensing, please contact [REDACTED]
*/
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

const reducedMotionMediaQuery = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
)
Object.defineProperty(reducedMotionMediaQuery, 'matches', {
  configurable: true,
  value: false,
})
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: () => reducedMotionMediaQuery,
})

const { createInstance } = await import('i18next')
const { I18nextProvider, initReactI18next } = await import('react-i18next')
const { ApiKeyGroupCombobox } = await import('../api-key-group-combobox')

const i18n = createInstance()
await i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {
      translation: {
        Auto: 'Auto',
        'Search...': 'Search...',
        'No group found.': 'No group found.',
        'Select a group': 'Select a group',
      },
    },
  },
})

const options = [
  { value: '@Auto', label: '@Auto', desc: 'Global automatic routing' },
  {
    value: 'vip',
    label: 'vip',
    desc: 'Priority access with a description long enough to truncate',
    ratio: 3,
  },
]

const groupStatus = {
  data: {
    complete: true,
    histories: {
      vip: [
        { status: 0, time: '2026-10-13T01:00:00Z' },
        { status: 1, time: '2026-10-13T02:00:00Z' },
      ],
    },
  },
  isPending: false,
  isError: false,
}

function renderPicker() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ApiKeyGroupCombobox
        options={options}
        groupCards
        groupStatus={groupStatus}
        value='vip'
        onValueChange={() => {}}
      />
    </I18nextProvider>
  )
}

function getRatioBadge(container: HTMLElement) {
  const badge = container.querySelector('[data-slot="group-ratio"]')
  if (!badge) throw new Error('Expected a ratio badge')
  return badge
}

function getStripGrid(container: HTMLElement) {
  const grid = container.querySelector('[data-heartbeat-strip="true"]')
  if (!grid) throw new Error('Expected a probe strip grid')
  return grid
}

// Check the strip and its row, not the popup's viewport constraint.
function hasMaxWidthClass(element: Element, row: Element) {
  let current: Element | null = element
  while (current && current !== row.parentElement) {
    if (
      [...current.classList].some((className) => className.startsWith('max-w-'))
    ) {
      return true
    }
    current = current.parentElement
  }
  return false
}

describe('API key group card layout', () => {
  test('keeps the ratio bubble on the label row and centered', () => {
    renderPicker()
    const trigger = screen.getByRole('combobox')
    const badge = getRatioBadge(trigger)
    const trailing = badge.parentElement

    expect(trailing).toHaveClass('items-center', 'self-center', 'shrink-0')
    expect(trailing?.parentElement).toHaveClass('items-center')
    expect(badge).toHaveClass('h-5', 'min-w-12', 'shrink-0', 'justify-end')
  })

  test('runs the probe row under the trailing column so the strip ends at the ratio bubble', () => {
    renderPicker()
    const trigger = screen.getByRole('combobox')
    const textColumn = within(trigger).getByText('vip').parentElement
    const strip = getStripGrid(trigger)
    const row = strip.closest('[class*="col-span-full"]')?.parentElement

    expect(textColumn).toHaveClass('min-w-0', 'flex-1')
    expect(textColumn?.contains(strip)).toBe(false)
    expect(row).toHaveClass('grid', 'grid-cols-[minmax(0,1fr)_auto]')
    expect(row?.contains(getRatioBadge(trigger))).toBe(true)
    expect(
      [...(strip.parentElement?.classList ?? [])].some(
        (className) => className === 'h-4'
      )
    ).toBe(true)
    expect(hasMaxWidthClass(strip, trigger)).toBe(false)
  })

  test('keeps dropdown options single-row with a centered ratio bubble', () => {
    renderPicker()
    fireEvent.click(screen.getByRole('combobox'))
    const option = screen.getByRole('option', { name: 'vip' })

    expect(option).not.toHaveClass('flex-col')
    expect(option).toHaveClass('items-center')
    expect(getRatioBadge(option).parentElement).toHaveClass(
      'shrink-0',
      'self-center'
    )
    expect(hasMaxWidthClass(getStripGrid(option), option)).toBe(false)
    expect(option.closest('[data-slot="popover-content"]')).toHaveClass(
      'w-[var(--anchor-width)]',
      'max-w-(--available-width)'
    )
    expect(option.querySelector('button')).toBeNull()
    expect([...option.querySelectorAll('[tabindex]')]).toHaveLength(0)
  })

  test('gives the Auto option a decorative routing filler instead of a probe line', () => {
    renderPicker()
    fireEvent.click(screen.getByRole('combobox'))
    const autoOption = screen.getByRole('option', { name: '@Auto' })
    const filler = autoOption.querySelector('[data-auto-group-filler="true"]')

    expect(autoOption).toHaveClass('items-center')
    expect(filler).not.toBeNull()
    expect(filler).toHaveAttribute('aria-hidden', 'true')
    expect(filler).toHaveClass('h-4')
    expect(filler?.querySelector('[data-heartbeat-strip="true"]')).toBeNull()
    expect(filler?.querySelector('[title]')).toBeNull()
    expect(autoOption).not.toHaveAccessibleDescription()
    expect(autoOption.querySelector('button')).toBeNull()
    expect([...autoOption.querySelectorAll('[tabindex]')]).toHaveLength(0)
  })
})
