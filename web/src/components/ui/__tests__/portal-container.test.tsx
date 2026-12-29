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
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DataTableRowActionMenu } from '@/components/data-table'

import { Combobox } from '../combobox'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
  ContextMenuItem,
} from '../context-menu'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '../drawer'
import { DropdownMenuItem } from '../dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../select'

const options = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Google' },
]

function ProviderCombobox(props: {
  onValueChange: (value: string | null) => void
}) {
  return (
    <Combobox
      options={options}
      value='openai'
      onValueChange={props.onValueChange}
      aria-label='Provider'
    />
  )
}

function ProviderSelect(props: {
  onValueChange: (value: string | null) => void
}) {
  return (
    <Select value='openai' onValueChange={props.onValueChange}>
      <SelectTrigger aria-label='Provider'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function FilterDrawer(props: { children: ReactNode }) {
  return (
    <Drawer open>
      <DrawerContent>
        <DrawerTitle>Filters</DrawerTitle>
        <DrawerDescription>Adjust the result filters</DrawerDescription>
        {props.children}
      </DrawerContent>
    </Drawer>
  )
}

// JSDOM does not implement the pointer-capture API used by the drawer.
const pointerCapture = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'setPointerCapture'
)

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
    configurable: true,
    value: () => undefined,
  })
})

afterEach(() => {
  if (pointerCapture) {
    Object.defineProperty(
      HTMLElement.prototype,
      'setPointerCapture',
      pointerCapture
    )
  } else {
    Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture')
  }
})

describe('popups inside a drawer', () => {
  it('renders combobox options inside the drawer dialog and clicking one applies it without closing the drawer', async () => {
    const change = vi.fn()
    render(
      <FilterDrawer>
        <ProviderCombobox onValueChange={change} />
      </FilterDrawer>
    )
    const user = userEvent.setup()
    const dialog = screen.getByRole('dialog', { name: 'Filters' })

    await user.click(within(dialog).getByRole('combobox', { name: 'Provider' }))
    const option = await within(dialog).findByRole('option', { name: 'Google' })
    expect(option).toHaveClass('rounded-control', 'min-h-9', 'overlay-option')
    expect(option.parentElement).toHaveClass('grid', 'gap-1')
    await user.hover(option)
    const current = within(dialog).getByRole('option', {
      name: 'OpenAI',
      selected: true,
    })
    expect(current).toHaveClass('aria-selected:bg-accent')
    expect(option).toHaveAttribute('data-highlighted')
    expect(
      option.closest('[data-slot=select-content],[data-slot=combobox-content]')
    ).toHaveClass('rounded-tile', 'overlay-popup')
    await user.click(option)

    expect(change).toHaveBeenCalledWith('gemini')
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
  })

  it('renders select options inside the drawer dialog and clicking one applies it without closing the drawer', async () => {
    const change = vi.fn()
    render(
      <FilterDrawer>
        <ProviderSelect onValueChange={change} />
      </FilterDrawer>
    )
    const user = userEvent.setup()
    const dialog = screen.getByRole('dialog', { name: 'Filters' })

    await user.click(within(dialog).getByRole('combobox', { name: 'Provider' }))
    const option = await within(dialog).findByRole('option', { name: 'Google' })
    expect(option).toHaveClass('rounded-control', 'min-h-9', 'overlay-option')
    expect(option.parentElement).toHaveClass('grid', 'gap-1')
    await user.hover(option)
    const current = within(dialog).getByRole('option', {
      name: 'OpenAI',
      selected: true,
    })
    expect(current).toHaveClass('aria-selected:bg-accent')
    expect(option).toHaveAttribute('data-highlighted')
    expect(
      option.closest('[data-slot=select-content],[data-slot=combobox-content]')
    ).toHaveClass('rounded-tile', 'overlay-popup')
    await user.click(option)

    expect(change).toHaveBeenCalledWith('gemini', expect.anything())
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
  })
})

describe('popups outside a drawer', () => {
  it('keeps row actions compact without changing their keyboard selection', async () => {
    const choose = vi.fn()
    const user = userEvent.setup()
    render(
      <DataTableRowActionMenu ariaLabel='Row options'>
        <DropdownMenuItem onClick={choose}>Open details</DropdownMenuItem>
      </DataTableRowActionMenu>
    )
    await user.click(screen.getByRole('button', { name: 'Row options' }))
    const menu = await screen.findByRole('menu')
    expect(menu).toHaveClass(
      'overlay-popup',
      'grid',
      'gap-1',
      'rounded-tile',
      '[&_[role^=menuitem]]:min-h-8'
    )
    await user.keyboard('{ArrowDown}{Enter}')
    expect(choose).toHaveBeenCalledOnce()
  })
  it('uses the standard row size and inherits the page theme in a context menu', async () => {
    const user = userEvent.setup()
    render(
      <ContextMenu>
        <ContextMenuTrigger>Preview</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem>Open</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    )
    await user.pointer({
      keys: '[MouseRight]',
      target: screen.getByText('Preview'),
    })
    const item = await screen.findByRole('menuitem', { name: 'Open' })
    expect(item).toHaveClass('min-h-9', 'rounded-control', 'overlay-option')
    expect(item.closest('[role=menu]')).toHaveClass(
      'overlay-popup',
      'grid',
      'gap-1',
      'rounded-tile'
    )
    expect(item.closest('[role=menu]')).not.toHaveClass('dark')
  })
  it('portals combobox options to document.body outside the component subtree', async () => {
    const view = render(<ProviderCombobox onValueChange={vi.fn()} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('combobox', { name: 'Provider' }))
    const listbox = await screen.findByRole('listbox')

    expect(document.body).toContainElement(listbox)
    expect(view.container).not.toContainElement(listbox)
  })

  it('portals select options to document.body outside the component subtree', async () => {
    const view = render(<ProviderSelect onValueChange={vi.fn()} />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('combobox', { name: 'Provider' }))
    const listbox = await screen.findByRole('listbox')

    expect(document.body).toContainElement(listbox)
    expect(view.container).not.toContainElement(listbox)
  })
})
