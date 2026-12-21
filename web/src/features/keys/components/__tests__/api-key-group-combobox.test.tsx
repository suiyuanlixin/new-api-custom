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
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

import zh from '@/i18n/locales/zh.json'

import type { ApiKeyGroupOption } from '../api-key-group-combobox'

let shouldReduceMotion = false
const reducedMotionMediaQuery = window.matchMedia('(prefers-reduced-motion)')
Object.defineProperty(reducedMotionMediaQuery, 'matches', {
  configurable: true,
  get: () => shouldReduceMotion,
})
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: () => reducedMotionMediaQuery,
})

function setReducedMotion(value: boolean) {
  shouldReduceMotion = value
  reducedMotionMediaQuery.dispatchEvent(new Event('change'))
}

const { useState } = await import('react')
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
        Ratio: 'Ratio',
        'Search...': 'Search...',
        'No group found.': 'No group found.',
        'Select a group': 'Select a group',
      },
    },
  },
})

const options = [
  {
    value: '@Auto',
    label: '@Auto',
    desc: 'Global automatic routing',
    ratio: '自动',
  },
  { value: 'default', label: 'default', desc: 'User group', ratio: 1 },
  { value: 'vip', label: 'vip', desc: 'Priority group', ratio: 3 },
]

function Harness(props: {
  initialValue: string
  groups?: ApiKeyGroupOption[]
}) {
  const [value, setValue] = useState(props.initialValue)

  return (
    <I18nextProvider i18n={i18n}>
      <ApiKeyGroupCombobox
        options={props.groups ?? options}
        value={value}
        onValueChange={setValue}
      />
      <output data-testid='selected-group'>{value}</output>
    </I18nextProvider>
  )
}

function getTrigger(): HTMLButtonElement {
  return screen.getByRole('combobox')
}

function getCommandItem(label: string): HTMLElement {
  const item = [
    ...document.querySelectorAll<HTMLElement>('[data-slot="command-item"]'),
  ].find((candidate) => candidate.textContent?.includes(label))
  if (!item) {
    throw new Error(`Expected command item containing "${label}"`)
  }
  return item
}

describe('API key group combobox Auto effect', () => {
  test.each([0, 0.8, 3])(
    'keeps the selected multiplier %s visible on mobile and lets long group descriptions shrink',
    (ratio) => {
      render(
        <Harness
          initialValue='vip'
          groups={[
            {
              value: 'vip',
              label: 'VIP',
              desc: 'Priority access with a very long description that must truncate',
              ratio,
            },
          ]}
        />
      )
      const trigger = getTrigger()
      const badge = trigger.querySelector('[data-slot="group-ratio"]')
      expect(badge).toHaveTextContent(`${ratio}x`)
      expect(badge?.parentElement).not.toHaveClass('hidden')
      expect(badge?.parentElement).toHaveClass('shrink-0')
      expect(
        within(trigger).getByText(
          'Priority access with a very long description that must truncate'
        ).parentElement
      ).toHaveClass('min-w-0', 'flex-1')
    }
  )
  test('keeps the built-in Auto title in Chinese while settings use Chinese wording', async () => {
    const chinese = createInstance()
    await chinese.use(initReactI18next).init({
      lng: 'zh',
      resources: { zh },
    })
    render(
      <I18nextProvider i18n={chinese}>
        <ApiKeyGroupCombobox
          options={options}
          value='@Auto'
          onValueChange={() => {}}
        />
      </I18nextProvider>
    )
    const trigger = getTrigger()
    expect(within(trigger).getAllByText('Auto')).toHaveLength(2)
    fireEvent.click(trigger)
    expect(
      within(getCommandItem('Global automatic routing')).getAllByText('Auto')
    ).toHaveLength(2)
    expect(chinese.t('Enable Auto routing')).toBe('自动选择分组')
    expect(chinese.t('Auto')).toBe('自动')
  })

  test('pins only the built-in Auto option first and leaves manually named groups ordinary', () => {
    setReducedMotion(false)
    render(
      <Harness
        initialValue='auto'
        groups={[
          {
            value: 'auto',
            label: 'auto',
            desc: 'Ordinary lower-case group',
            ratio: 0.8,
          },
          {
            value: 'Auto',
            label: 'Auto',
            desc: 'Ordinary title-case group',
            ratio: 1.2,
          },
          ...options,
        ]}
      />
    )
    const trigger = getTrigger()
    expect(trigger).not.toHaveAttribute('data-auto-group-effect')
    fireEvent.click(trigger)
    const choices = [...document.querySelectorAll('[data-slot=command-item]')]
    expect(choices[0]).not.toHaveAttribute('data-auto-group-effect')
    expect(choices[0]).toHaveTextContent('Global automatic routing')
    for (const description of [
      'Ordinary lower-case group',
      'Ordinary title-case group',
    ]) {
      const item = getCommandItem(description)
      expect(item).not.toHaveAttribute('data-auto-group-effect')
      expect(item.querySelector('[data-auto-group-flow-border]')).toBeNull()
    }
    fireEvent.click(getCommandItem('Ordinary title-case group'))
    expect(trigger).not.toHaveAttribute('data-auto-group-effect')
    expect(screen.getByTestId('selected-group')).toHaveTextContent('Auto')
  })

  test('uses the frameless multiplier figure in the selected group and dropdown options', () => {
    setReducedMotion(false)
    render(<Harness initialValue='@Auto' />)

    const trigger = getTrigger()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveAttribute('data-auto-group-effect', 'trigger')
    expect(trigger).not.toHaveClass('bg-linear-to-r', 'overflow-hidden')
    expect(trigger).toHaveClass('overflow-visible')

    const triggerFlowBorder = trigger.querySelector<HTMLElement>(
      '[data-auto-group-flow-border]'
    )
    expect(triggerFlowBorder).toHaveAttribute('aria-hidden', 'true')
    expect(triggerFlowBorder).toHaveClass(
      'pointer-events-none',
      'auto-group-flow-border'
    )

    const triggerRatio = trigger.querySelector('[data-slot="group-ratio"]')
    expect(triggerRatio).toHaveTextContent('Auto')
    expect(triggerRatio).not.toHaveTextContent('Ratio')
    expect(triggerRatio).not.toHaveTextContent('x')
    expect(trigger).not.toHaveTextContent('自动')
    expect(triggerRatio).toHaveClass(
      'relative',
      'h-5',
      'min-w-12',
      'shrink-0',
      'justify-end',
      'text-primary'
    )
    expect(triggerRatio).not.toHaveClass(
      'rounded-full',
      'border-primary/40',
      'bg-primary/10',
      'overflow-visible'
    )
    expect(
      triggerRatio?.querySelector('[data-auto-group-flow-underline]')
    ).toBeNull()
    expect(
      triggerRatio?.querySelector('[aria-hidden="true"].bg-primary')
    ).not.toBeNull()

    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')

    const autoOption = getCommandItem('Global automatic routing')
    expect(autoOption).not.toHaveAttribute('data-auto-group-effect')
    expect(autoOption).toHaveAttribute('aria-selected', 'true')
    expect(autoOption).not.toHaveClass('bg-linear-to-r')
    expect(autoOption.querySelector('[data-auto-group-flow-border]')).toBeNull()
    const optionRatio = autoOption.querySelector('[data-slot="group-ratio"]')
    expect(optionRatio).toHaveTextContent('Auto')
    expect(optionRatio).not.toHaveTextContent('Ratio')
    expect(
      optionRatio?.querySelector('[data-auto-group-flow-underline]')
    ).toBeNull()

    const defaultOption = getCommandItem('User group')
    expect(defaultOption).not.toHaveAttribute('data-auto-group-effect')
    expect(defaultOption.querySelector('[data-auto-group-flow-border]')).toBe(
      null
    )
    const defaultFigure = within(defaultOption).getByText('1x')
    const defaultRatio = defaultFigure.closest('[data-slot="group-ratio"]')
    expect(defaultRatio).toHaveClass(
      'h-5',
      'min-w-12',
      'shrink-0',
      'justify-end',
      'text-muted-foreground'
    )
    expect(defaultFigure).toHaveClass('numeric-value')
    expect(
      [...(defaultRatio?.classList ?? [])].some(
        (className) =>
          className.startsWith('border') || className.startsWith('bg-')
      )
    ).toBe(false)
    expect(defaultRatio).not.toHaveTextContent('Ratio')
    expect(
      defaultOption.querySelector('[data-auto-group-effect="ratio"]')
    ).toBe(null)
  })

  test('keeps search and selection behavior while leaving normal groups unstyled', async () => {
    setReducedMotion(false)
    const { container } = render(<Harness initialValue='@Auto' />)

    const trigger = getTrigger()
    fireEvent.click(trigger)

    fireEvent.input(screen.getByPlaceholderText('Search...'), {
      target: { value: 'vip' },
    })

    const visibleOptions = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="command-item"]'),
    ]
    expect(
      visibleOptions.some((option) =>
        option.textContent?.includes('Global automatic routing')
      )
    ).toBe(false)
    const vipOption = getCommandItem('Priority group')
    fireEvent.click(vipOption)

    expect(within(container).getByTestId('selected-group')).toHaveTextContent(
      'vip'
    )
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).not.toHaveAttribute('data-auto-group-effect')
    expect(trigger.querySelector('[data-auto-group-flow-border]')).toBe(null)
  })

  test('preserves the static Auto treatment but omits moving layers for reduced motion', async () => {
    setReducedMotion(true)
    render(<Harness initialValue='@Auto' />)

    const trigger = getTrigger()
    expect(trigger).toHaveAttribute('data-auto-group-effect', 'trigger')
    expect(trigger.querySelector('[data-auto-group-flow-border]')).toBe(null)
    expect(trigger.querySelector('[data-auto-group-flow-underline]')).toBe(null)
    expect(within(trigger).getAllByText('Auto')).toHaveLength(2)

    fireEvent.click(trigger)
    const autoOption = getCommandItem('Global automatic routing')
    expect(autoOption).not.toHaveAttribute('data-auto-group-effect')
    expect(autoOption.querySelector('[data-auto-group-flow-border]')).toBe(null)
    expect(within(autoOption).getAllByText('Auto')).toHaveLength(2)
    setReducedMotion(false)
  })

  test('shows the moving border only after choosing Auto, never inside the dropdown', () => {
    setReducedMotion(false)
    render(<Harness initialValue='default' />)
    const trigger = getTrigger()
    expect(trigger.querySelector('[data-auto-group-flow-border]')).toBeNull()

    fireEvent.click(trigger)
    const autoOption = getCommandItem('Global automatic routing')
    expect(autoOption.querySelector('[data-auto-group-flow-border]')).toBeNull()
    fireEvent.click(autoOption)

    expect(screen.getByTestId('selected-group')).toHaveTextContent('@Auto')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(
      trigger.querySelector('[data-auto-group-flow-border]')
    ).not.toBeNull()
  })
})

describe('API key group combobox group tags', () => {
  const taggedGroups: ApiKeyGroupOption[] = [
    { value: 'default', label: 'default', desc: 'User group', ratio: 1 },
    {
      value: 'vip',
      label: 'vip',
      desc: 'Priority group',
      ratio: 3,
      tag: 'Ultra Fast',
    },
  ]

  test('shows the tag beside the group name in the selected card and the dropdown', () => {
    render(<Harness initialValue='vip' groups={taggedGroups} />)

    const trigger = getTrigger()
    expect(
      within(trigger).getByText('Ultra Fast').closest('[data-slot="badge"]')
    ).not.toBeNull()

    fireEvent.click(trigger)
    expect(
      within(getCommandItem('Priority group'))
        .getByText('Ultra Fast')
        .closest('[data-slot="badge"]')
    ).not.toBeNull()
    expect(
      getCommandItem('User group').querySelector('[data-slot="badge"]')
    ).toBeNull()
  })

  test('finds a group by its tag and leaves an untagged group out of that search', () => {
    render(<Harness initialValue='default' groups={taggedGroups} />)

    fireEvent.click(getTrigger())
    const search = screen.getByPlaceholderText('Search...')
    fireEvent.change(search, { target: { value: 'ultra' } })
    expect([
      ...document.querySelectorAll('[data-slot="command-item"]'),
    ]).toHaveLength(1)
    expect(getCommandItem('Priority group')).toHaveTextContent('Ultra Fast')

    fireEvent.change(search, { target: { value: 'user group' } })
    expect([
      ...document.querySelectorAll('[data-slot="command-item"]'),
    ]).toHaveLength(1)
    expect(getCommandItem('User group')).not.toHaveTextContent('Ultra Fast')
  })
})
