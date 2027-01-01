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
import { fireEvent, render, within } from '@testing-library/react'
import { describe, expect, test } from 'vitest'

const { useState } = await import('react')
const { createInstance } = await import('i18next')
const { I18nextProvider, initReactI18next } = await import('react-i18next')
const { AutoGroupOrderEditor } = await import('../auto-group-order-editor')

const i18n = createInstance()
await i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {
      translation: {
        '{{count}} / {{max}} groups selected':
          '{{count}} / {{max}} groups selected',
        'Add Auto group': 'Add Auto group',
        'Auto group order': 'Auto group order',
        'Drag {{group}} to reorder': 'Drag {{group}} to reorder',
        'Inherit global Auto order': 'Inherit global Auto order',
        'Maximum {{max}} groups selected': 'Maximum {{max}} groups selected',
        'Move {{group}} down': 'Move {{group}} down',
        'Move {{group}} up': 'Move {{group}} up',
        'No available groups in the global Auto order.':
          'No available groups in the global Auto order.',
        'No valid custom Auto groups remain. Add a group or restore global Auto.':
          'No valid custom Auto groups remain. Add a group or restore global Auto.',
        'No custom groups. Saving will inherit the complete global Auto order.':
          'No custom groups. Saving will inherit the complete global Auto order.',
        'Remove {{group}}': 'Remove {{group}}',
        'Restore global Auto': 'Restore global Auto',
        Ratio: 'Ratio',
        'Search...': 'Search...',
        'No group found.': 'No group found.',
        'Select a group': 'Select a group',
        'Using the complete global Auto order ({{count}} groups)':
          'Using the complete global Auto order ({{count}} groups)',
      },
    },
  },
})

const globalOptions = [
  { value: 'vip', label: 'VIP', desc: 'Priority access', ratio: 3 },
  { value: 'default', label: 'Default', desc: 'Standard access', ratio: 1 },
  { value: 'team', label: 'Team', desc: 'Shared access', ratio: 2 },
]

function Harness(props: { initialGroups?: string[] }) {
  const [groups, setGroups] = useState(
    props.initialGroups ?? ['default', 'vip']
  )
  const [mode, setMode] = useState<'inherit' | 'custom'>('custom')
  return (
    <I18nextProvider i18n={i18n}>
      <AutoGroupOrderEditor
        value={groups}
        mode={mode}
        options={[
          { value: '@Auto', label: '@Auto' },
          { value: 'default', label: 'default', ratio: 1 },
          { value: 'vip', label: 'vip', ratio: 2 },
          { value: 'team', label: 'team', ratio: 3 },
        ]}
        globalOptions={globalOptions}
        maxCount={2}
        onChange={(value) => {
          setGroups(value.groups)
          setMode(value.mode)
        }}
      />
      <output data-testid='order'>{groups.join(',')}</output>
      <output data-testid='mode'>{mode}</output>
    </I18nextProvider>
  )
}

function InheritanceHarness(props: { globalOptions?: typeof globalOptions }) {
  const [groups, setGroups] = useState<string[]>([])
  const [mode, setMode] = useState<'inherit' | 'custom'>('inherit')

  return (
    <I18nextProvider i18n={i18n}>
      <AutoGroupOrderEditor
        value={groups}
        mode={mode}
        options={[{ value: '@Auto', label: '@Auto' }, ...globalOptions]}
        globalOptions={props.globalOptions ?? globalOptions}
        maxCount={2}
        onChange={(value) => {
          setGroups(value.groups)
          setMode(value.mode)
        }}
      />
      <output data-testid='order'>{groups.join(',')}</output>
      <output data-testid='mode'>{mode}</output>
    </I18nextProvider>
  )
}

function CustomEmptyHarness() {
  const [groups, setGroups] = useState<string[]>([])
  const [mode, setMode] = useState<'inherit' | 'custom'>('custom')

  return (
    <I18nextProvider i18n={i18n}>
      <AutoGroupOrderEditor
        value={groups}
        mode={mode}
        options={[{ value: '@Auto', label: '@Auto' }, ...globalOptions]}
        globalOptions={globalOptions}
        maxCount={2}
        onChange={(value) => {
          setGroups(value.groups)
          setMode(value.mode)
        }}
      />
      <output data-testid='order'>{groups.join(',')}</output>
      <output data-testid='mode'>{mode}</output>
    </I18nextProvider>
  )
}

function TaggedHarness(props: { mode?: 'inherit' | 'custom' }) {
  const [groups, setGroups] = useState(['vip', 'default'])
  const [mode, setMode] = useState<'inherit' | 'custom'>(props.mode ?? 'custom')
  const taggedOptions = [
    { value: '@Auto', label: '@Auto' },
    { value: 'vip', label: 'vip', ratio: 2, tag: 'Fast' },
    { value: 'default', label: 'default', ratio: 1 },
  ]

  return (
    <I18nextProvider i18n={i18n}>
      <AutoGroupOrderEditor
        value={groups}
        mode={mode}
        options={taggedOptions}
        globalOptions={taggedOptions.filter(
          (option) => option.value !== '@Auto'
        )}
        maxCount={5}
        onChange={(value) => {
          setGroups(value.groups)
          setMode(value.mode)
        }}
      />
    </I18nextProvider>
  )
}

function findButton(container: HTMLElement, label: string): HTMLButtonElement {
  return within(container).getByRole('button', { name: label })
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

describe('Auto group order editor', () => {
  test('moves the highlighted first position with the visible order while keeping group details and actions together', () => {
    const { container } = render(<InheritanceHarness />)
    const list = within(container).getByRole('list', {
      name: 'Auto group order',
    })
    const [first, second] = within(list).getAllByRole('listitem')
    expect(first).toHaveClass(
      'first:rounded-t-control',
      'last:rounded-b-control'
    )
    expect(findButton(first, 'Drag vip to reorder')).toContainElement(
      within(first).getByText('1')
    )
    expect(within(first).getByText('1')).toHaveClass(
      'bg-primary',
      'rounded-full'
    )
    expect(within(first).getByText('vip')).toHaveClass('truncate')
    expect(within(first).getByText('3x')).toBeVisible()
    expect(within(second).getByText('2')).toHaveClass('bg-tone-blue')
    fireEvent.click(findButton(container, 'Move vip down'))
    expect(within(second).getByText('1')).toHaveClass('bg-primary')
    expect(findButton(second, 'Move default up')).toBeDisabled()
    expect(within(first).getByText('2')).toHaveClass('bg-tone-blue')
    expect(findButton(first, 'Move vip up')).toBeEnabled()
  })

  test('shows the group tag on its list row and leaves untagged rows plain', () => {
    const { container } = render(<TaggedHarness />)

    const taggedRow = findButton(container, 'Remove vip').closest('li')
    const plainRow = findButton(container, 'Remove default').closest('li')
    expect(taggedRow).not.toBeNull()
    expect(plainRow).not.toBeNull()
    const tag = within(taggedRow as HTMLElement).getByText('Fast')
    expect(tag).toHaveClass('truncate')
    expect(tag.closest('[data-slot="badge"]')).toHaveClass('min-w-0', 'shrink')
    expect(
      (plainRow as HTMLElement).querySelector('[data-slot="badge"]')
    ).toBeNull()
  })

  test('shows the group tag on inherited rows and keeps it after reordering', () => {
    const { container } = render(<TaggedHarness mode='inherit' />)

    expect(container).toHaveTextContent(
      'Using the complete global Auto order (2 groups)'
    )
    expect(
      within(
        findButton(container, 'Remove vip').closest('li') as HTMLElement
      ).getByText('Fast')
    ).toBeInTheDocument()

    fireEvent.click(findButton(container, 'Move vip down'))
    expect(
      within(
        findButton(container, 'Remove vip').closest('li') as HTMLElement
      ).getByText('Fast')
    ).toBeInTheDocument()
  })

  test('enforces the limit and exposes accessible reorder controls', () => {
    const { container } = render(<Harness />)

    const addButton = within(container).getByRole('combobox')
    expect(addButton).toBeDisabled()
    expect(container).toHaveTextContent('2 / 2 groups selected')
    expect(
      within(container).getByRole('group', { name: 'Auto group order' })
    ).toBeInTheDocument()
    expect(findButton(container, 'Drag default to reorder').type).toBe('button')

    fireEvent.click(findButton(container, 'Move default down'))
    expect(within(container).getByTestId('order')).toHaveTextContent(
      'vip,default'
    )

    fireEvent.keyDown(findButton(container, 'Drag vip to reorder'), {
      key: 'ArrowDown',
    })
    expect(within(container).getByTestId('order')).toHaveTextContent(
      'default,vip'
    )
  })

  test('adds and removes groups, then restores inheritance as an empty value', () => {
    const { container } = render(<Harness />)
    fireEvent.click(findButton(container, 'Remove vip'))

    expect(within(container).getByTestId('order')).toHaveTextContent('default')
    const addButton = within(container).getByRole('combobox')
    expect(addButton).toBeEnabled()
    expect(addButton).toHaveAccessibleName('Add Auto group')
    expect(addButton).toHaveClass('rounded-full', 'bg-accent')

    fireEvent.click(addButton)
    fireEvent.click(getCommandItem('team'))
    expect(within(container).getByTestId('order')).toHaveTextContent(
      'default,team'
    )
    expect(addButton).toBeDisabled()
    expect(addButton).toHaveAccessibleName('Maximum 2 groups selected')

    fireEvent.click(
      within(container).getByRole('button', { name: 'Restore global Auto' })
    )

    expect(within(container).getByTestId('order')).toBeEmptyDOMElement()
    expect(within(container).getByTestId('mode')).toHaveTextContent('inherit')
    expect(container).toHaveTextContent(
      'Using the complete global Auto order (3 groups)'
    )

    expect(findButton(container, 'Move vip down')).toBeEnabled()
  })

  test('edits the complete inherited order without truncating it to the custom limit', () => {
    const { container } = render(<InheritanceHarness />)
    expect(container).toHaveTextContent(
      'Using the complete global Auto order (3 groups)'
    )
    expect(within(container).getByTestId('order')).toBeEmptyDOMElement()
    expect(within(container).getByTestId('mode')).toHaveTextContent('inherit')
    expect(findButton(container, 'Move team down')).toBeDisabled()
    expect(within(container).getByRole('combobox')).toBeDisabled()
    fireEvent.click(findButton(container, 'Move vip down'))
    expect(within(container).getByTestId('order')).toHaveTextContent(
      'default,vip,team'
    )
    expect(within(container).getByTestId('mode')).toHaveTextContent('custom')
    fireEvent.click(findButton(container, 'Remove team'))
    expect(within(container).getByTestId('order')).toHaveTextContent(
      'default,vip'
    )
    fireEvent.click(findButton(container, 'Restore global Auto'))
    expect(within(container).getByTestId('order')).toBeEmptyDOMElement()
    expect(within(container).getByTestId('mode')).toHaveTextContent('inherit')
    expect(findButton(container, 'Move vip up')).toBeDisabled()
  })

  test('shows an explicit empty state when the global Auto order has no groups', () => {
    const { container } = render(<InheritanceHarness globalOptions={[]} />)

    expect(container).toHaveTextContent(
      'Using the complete global Auto order (0 groups)'
    )
    expect(container).toHaveTextContent(
      'No available groups in the global Auto order.'
    )
    expect(container.querySelector('[data-slot="global-auto-order"]')).toBe(
      null
    )
  })

  test('keeps an empty custom order distinct from global inheritance', () => {
    const { container } = render(<CustomEmptyHarness />)

    expect(within(container).getByTestId('mode')).toHaveTextContent('custom')
    expect(container).toHaveTextContent(
      'No valid custom Auto groups remain. Add a group or restore global Auto.'
    )
    expect(container.querySelector('[data-slot="global-auto-order"]')).toBe(
      null
    )

    const restoreButton = within(container).getByRole('button', {
      name: 'Restore global Auto',
    })
    expect(restoreButton).toBeEnabled()
    fireEvent.click(restoreButton)

    expect(within(container).getByTestId('mode')).toHaveTextContent('inherit')
    expect(findButton(container, 'Move vip down')).toBeEnabled()
  })

  test('adding to an inherited chain preserves its existing groups', () => {
    const { container } = render(
      <InheritanceHarness globalOptions={globalOptions.slice(0, 1)} />
    )
    fireEvent.click(within(container).getByRole('combobox'))
    fireEvent.click(getCommandItem('Default'))
    expect(within(container).getByTestId('mode')).toHaveTextContent('custom')
    expect(within(container).getByTestId('order')).toHaveTextContent(
      'vip,default'
    )
  })

  test('removing an inherited group creates a custom order with the remaining groups', () => {
    const { container } = render(<InheritanceHarness />)
    fireEvent.click(findButton(container, 'Remove default'))
    expect(within(container).getByTestId('mode')).toHaveTextContent('custom')
    expect(within(container).getByTestId('order')).toHaveTextContent('vip,team')
  })

  test('removing the last custom group does not silently enable inheritance', () => {
    const { container } = render(<Harness initialGroups={['default']} />)
    fireEvent.click(findButton(container, 'Remove default'))

    expect(within(container).getByTestId('order')).toBeEmptyDOMElement()
    expect(within(container).getByTestId('mode')).toHaveTextContent('custom')
    expect(container).toHaveTextContent(
      'No valid custom Auto groups remain. Add a group or restore global Auto.'
    )
  })
})
