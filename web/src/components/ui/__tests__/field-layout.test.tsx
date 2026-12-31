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
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { TagInput } from '@/components/tag-input'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../accordion'
import { Badge } from '../badge'
import { Button } from '../button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../collapsible'
import { Combobox } from '../combobox'
import { FormItem } from '../form'
import { Input } from '../input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../select'
import { Slider } from '../slider'
import { Tabs, TabsList, TabsTrigger } from '../tabs'
import { Toggle } from '../toggle'

it('uses the same radius for links, buttons and text controls', () => {
  render(
    <>
      <Button render={<a href='/dashboard' />}>Open dashboard</Button>
      <Button>Save</Button>
      <Button variant='outline'>Cancel</Button>
      <Input aria-label='Name' />
      <Badge>Active</Badge>
    </>
  )
  const entry = screen.getByRole('button', { name: 'Open dashboard' })
  expect(entry).toHaveAttribute('href', '/dashboard')
  expect(entry).toHaveClass('rounded-control')
  expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('bg-primary')
  expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass(
    'bg-secondary'
  )
  expect(screen.getByText('Active')).toHaveClass('rounded-4xl')
  for (const control of [
    screen.getByRole('button', { name: 'Save' }),
    screen.getByRole('button', { name: 'Cancel' }),
    screen.getByRole('textbox'),
  ]) {
    expect(control).toHaveClass('rounded-control', 'h-9')
    expect(control).not.toHaveClass('rounded-full')
  }
})

it('distinguishes selected alternatives without depending on the fill alone', () => {
  render(
    <Button variant='choice' aria-pressed>
      Monthly
    </Button>
  )
  expect(screen.getByRole('button', { pressed: true })).toHaveClass(
    'aria-pressed:ring-2',
    'aria-pressed:ring-inset'
  )
})

it('highlights the selected tab while keeping the select a standalone control', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Tabs defaultValue='all'>
        <TabsList aria-label='Scope'>
          <TabsTrigger value='all'>All</TabsTrigger>
          <TabsTrigger value='self'>Mine</TabsTrigger>
        </TabsList>
      </Tabs>
      <Select
        defaultValue='any'
        items={[
          { value: 'any', label: 'Any result' },
          { value: 'success', label: 'Success' },
        ]}
      >
        <SelectTrigger aria-label='Result'>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='any'>Any result</SelectItem>
          <SelectItem value='success'>Success</SelectItem>
        </SelectContent>
      </Select>
    </>
  )
  await user.tab()
  expect(screen.getByRole('tab', { name: 'All' })).toHaveFocus()
  await user.keyboard('{ArrowRight}{Enter}')
  expect(screen.getByRole('tab', { name: 'Mine', selected: true })).toHaveClass(
    'data-active:bg-accent'
  )
  expect(screen.getByRole('tab', { name: 'Mine' })).not.toHaveClass(
    'outline-none'
  )
  const trigger = screen.getByRole('combobox', { name: 'Result' })
  await user.click(trigger)
  const option = await screen.findByRole('option', { name: 'Success' })
  expect(screen.getByRole('tablist')).toHaveClass('gap-1', 'rounded-control')
  expect(trigger).toHaveClass('rounded-control')
  expect(option.closest('[data-slot=select-content]')).toHaveClass(
    'rounded-tile'
  )
  expect(option).toHaveClass('rounded-control')
  await user.click(option)
  expect(trigger).toHaveTextContent('Success')
})

it('uses vertical arrow navigation for a vertical tab list', async () => {
  const user = userEvent.setup()
  render(
    <Tabs orientation='vertical' defaultValue='one'>
      <TabsList aria-label='Options'>
        <TabsTrigger value='one'>One</TabsTrigger>
        <TabsTrigger value='two'>Two</TabsTrigger>
      </TabsList>
    </Tabs>
  )
  await user.tab()
  await user.keyboard('{ArrowDown}{Enter}')
  expect(screen.getByRole('tab', { name: 'Two', selected: true })).toHaveFocus()
  expect(screen.getByRole('tablist')).toHaveAttribute(
    'aria-orientation',
    'vertical'
  )
})

it('shows one focus indicator for a tag input and keeps tag removal keyboard accessible', async () => {
  const user = userEvent.setup()
  const changes: string[][] = []
  render(
    <TagInput
      value={['fast', 'vision']}
      onChange={(tags) => changes.push(tags)}
    />
  )
  expect(screen.getByRole('textbox').parentElement).toHaveClass(
    'bg-field',
    'focus-within:ring-[3px]'
  )
  await user.tab()
  expect(screen.getByRole('button', { name: 'Remove fast' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(changes).toEqual([['vision']])
})

it('opens a section with the keyboard and leaves the trigger in the tab order', async () => {
  const user = userEvent.setup()
  render(
    <Collapsible>
      <CollapsibleTrigger variant='section'>
        Advanced settings
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Input aria-label='Path' />
      </CollapsibleContent>
    </Collapsible>
  )
  const trigger = screen.getByRole('button', {
    name: 'Advanced settings',
    expanded: false,
  })
  await user.tab()
  expect(trigger).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await user.tab()
  expect(screen.getByRole('textbox', { name: 'Path' })).toHaveFocus()
  await user.tab({ shift: true })
  await user.keyboard(' ')
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
  expect(trigger).toHaveFocus()
})

it('keeps keyboard focus on a choice as the pressed state changes', async () => {
  const user = userEvent.setup()
  render(<Toggle>Show details</Toggle>)
  const toggle = screen.getByRole('button', {
    name: 'Show details',
    pressed: false,
  })
  await user.tab()
  expect(toggle).toHaveFocus()
  await user.keyboard(' ')
  expect(toggle).toHaveAttribute('aria-pressed', 'true')
  expect(toggle).toHaveClass(
    'aria-pressed:bg-accent',
    'focus-visible:ring-[3px]'
  )
  expect(toggle).not.toHaveClass('outline-none')
  await user.keyboard('{Enter}')
  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  expect(toggle).toHaveFocus()
})

it('does not animate toolbar action dimensions when a density preference is applied', () => {
  render(
    <>
      <Button>Filter</Button>
      <Toggle>Price mode</Toggle>
    </>
  )
  for (const action of screen.getAllByRole('button')) {
    expect(action).not.toHaveClass('outline-none')
    expect(action).not.toHaveClass('transition-all')
    expect(action).not.toHaveClass('active:not-aria-[haspopup]:translate-y-px')
  }
})

it('exposes one keyboard target per slider value and skips disabled thumbs', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Slider thumbAlignment='center' defaultValue={0} />
      <Slider thumbAlignment='center' disabled defaultValue={5} />
      <Slider thumbAlignment='center' defaultValue={[10, 80]} />
    </>
  )
  const thumbs = screen.getAllByRole('slider')
  expect(thumbs).toHaveLength(4)
  await user.tab()
  expect(thumbs[0]).toHaveFocus()
  await user.keyboard('{ArrowRight}{ArrowRight}')
  expect(thumbs[0]).toHaveValue('2')
  expect(thumbs[1]).toBeDisabled()
  await user.tab()
  expect(thumbs[2]).toHaveFocus()
  await user.tab()
  expect(thumbs[3]).toHaveFocus()
})

it.each([
  [undefined, 'h-9'],
  ['h-7', 'h-7'],
  ['h-9', 'h-9'],
] as const)(
  'aligns the searchable field border with an adjacent input (%s)',
  (height, expected) => {
    render(
      <>
        <Input aria-label='Name' className={height} />
        <Combobox aria-label='Provider' options={[]} className={height} />
      </>
    )
    const control = screen.getByRole('combobox', { name: 'Provider' })
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveClass(expected)
    expect(control.closest('[data-slot="input-group"]')).toHaveClass(expected)
    expect(control).toHaveClass('h-full')
  }
)

it.each([
  ['default', 'h-9'],
  ['sm', 'h-8'],
] as const)('respects a row height override on a %s select', (size, height) => {
  render(
    <Select>
      <SelectTrigger size={size} className={height} aria-label='Page size'>
        <SelectValue />
      </SelectTrigger>
    </Select>
  )
  const select = screen.getByRole('combobox', { name: 'Page size' })
  expect(select).toHaveClass(height)
  expect(select.className).not.toMatch(/data-\[size=[^\]]+\]:h-/)
})

it('keeps neighboring fields top-aligned when one has longer help text', () => {
  render(
    <div className='grid grid-cols-2'>
      <FormItem>
        <label htmlFor='name'>Name</label>
        <Input id='name' />
      </FormItem>
      <FormItem>
        <label htmlFor='url'>URL</label>
        <Input id='url' aria-describedby='url-help' />
        <p id='url-help'>Use the full address including its path.</p>
      </FormItem>
    </div>
  )
  for (const field of screen.getAllByRole('textbox')) {
    expect(field.closest('[data-slot="form-item"]')).toHaveClass(
      'content-start'
    )
  }
})

it('keeps pointer handlers, keyboard activation and disabled buttons intact with press feedback', async () => {
  const user = userEvent.setup()
  const press = vi.fn()
  const activate = vi.fn()
  render(
    <>
      <Button onPointerDown={press} onClick={activate}>
        Apply
      </Button>
      <Button disabled onClick={activate}>
        Unavailable
      </Button>
    </>
  )
  const button = screen.getByRole('button', { name: 'Apply' })
  await user.click(button)
  expect(press).toHaveBeenCalledTimes(1)
  // The test environment requests reduced motion. Pressing must not start a ripple.
  expect(button.style.getPropertyValue('--press-x')).toBe('')
  expect(activate).toHaveBeenCalledTimes(1)
  expect(button).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(activate).toHaveBeenCalledTimes(2)
  await user.click(screen.getByRole('button', { name: 'Unavailable' }))
  expect(activate).toHaveBeenCalledTimes(2)
})

it('keeps a disclosure keyboard-operable through repeated direction changes', async () => {
  const user = userEvent.setup()
  render(
    <Accordion>
      <AccordionItem value='info'>
        <AccordionTrigger>Details</AccordionTrigger>
        <AccordionContent>Panel contents</AccordionContent>
      </AccordionItem>
    </Accordion>
  )
  const trigger = screen.getByRole('button', { name: 'Details' })
  await user.tab()
  expect(trigger).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(screen.getByText('Panel contents')).toBeVisible()
  await user.keyboard('{Enter}{Enter}')
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  expect(trigger).toHaveFocus()
  expect(screen.getByText('Panel contents')).toBeVisible()
})
