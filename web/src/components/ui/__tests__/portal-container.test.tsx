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

import { Combobox } from '../combobox'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '../drawer'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '../popover'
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
  it('keeps filters and action menus interactive inside the drawer', async () => {
    const user = userEvent.setup()
    const apply = vi.fn()
    render(
      <FilterDrawer>
        <Popover>
          <PopoverTrigger>More filters</PopoverTrigger>
          <PopoverContent>Advanced filters</PopoverContent>
        </Popover>
        <DropdownMenu>
          <DropdownMenuTrigger>More actions</DropdownMenuTrigger>
          <DropdownMenuContent align='end'>
            <DropdownMenuItem onClick={apply}>Apply</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </FilterDrawer>
    )
    const drawer = screen.getByRole('dialog', { name: 'Filters' })
    await user.click(
      within(drawer).getByRole('button', { name: 'More filters' })
    )
    const filters = screen.getByText('Advanced filters')
    expect(drawer).toContainElement(filters)
    expect(filters).toHaveAttribute('data-side', 'bottom')
    expect(filters).toHaveAttribute('data-align', 'start')
    await user.keyboard('{Escape}')
    await user.click(
      within(drawer).getByRole('button', { name: 'More actions' })
    )
    const menu = await within(drawer).findByRole('menu')
    expect(menu).toHaveAttribute('data-align', 'end')
    await user.click(within(menu).getByRole('menuitem', { name: 'Apply' }))
    expect(apply).toHaveBeenCalledOnce()
    expect(drawer).toBeVisible()
  })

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
    await user.click(
      await within(dialog).findByRole('option', { name: 'Google' })
    )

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
    await user.click(
      await within(dialog).findByRole('option', { name: 'Google' })
    )

    expect(change).toHaveBeenCalledWith('gemini', expect.anything())
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeInTheDocument()
  })
})

describe('popups outside a drawer', () => {
  it('keeps selected items below the field rather than centering the menu over it', async () => {
    const user = userEvent.setup()
    render(<ProviderSelect onValueChange={vi.fn()} />)
    const trigger = screen.getByRole('combobox', { name: 'Provider' })
    await user.click(trigger)
    const popup = screen
      .getByRole('listbox')
      .closest('[data-slot=select-content]')
    expect(popup).toHaveAttribute('data-side', 'bottom')
    expect(popup).toHaveAttribute('data-align', 'start')
    expect(popup).toHaveAttribute('data-align-trigger', 'false')
    expect(
      screen.getByRole('option', { name: 'OpenAI', selected: true })
    ).toBeVisible()
    await user.keyboard('{Escape}')
    expect(trigger).toHaveFocus()
  })

  it('escapes a clipping field container on narrow screens', async () => {
    const original = window.matchMedia
    const match = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((query) => ({
        ...original(query),
        matches: query === '(max-width: 640px)',
      }))
    try {
      const view = render(
        <div className='overflow-hidden'>
          <ProviderSelect onValueChange={vi.fn()} />
        </div>
      )
      const user = userEvent.setup()
      await user.click(screen.getByRole('combobox', { name: 'Provider' }))
      expect(view.container).not.toContainElement(
        await screen.findByRole('listbox')
      )
    } finally {
      match.mockRestore()
    }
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
