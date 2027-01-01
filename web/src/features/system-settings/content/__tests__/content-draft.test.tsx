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

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect } from 'vitest'

import { FAQSection } from '../faq-section'

it('retains unsaved entries when returning from a full-page subtask and on background refresh', async () => {
  const client = new QueryClient()
  const user = userEvent.setup()
  const view = (data: string) => (
    <QueryClientProvider client={client}>
      <FAQSection enabled data={data} />
    </QueryClientProvider>
  )
  const { rerender } = render(view('[]'))
  const add = screen.getByRole('button', { name: 'Add FAQ' })
  await user.click(add)
  const editor = screen.getByRole('dialog', { name: 'Add FAQ' })
  expect(editor).toHaveAttribute('data-workspace-page')
  expect(within(editor).queryByRole('button', { name: 'Cancel' })).toBeNull()
  const inputs = within(editor).getAllByRole('textbox')
  await user.type(inputs[0], 'Local question')
  await user.type(inputs[1], 'Local answer')
  await user.click(within(editor).getByRole('button', { name: 'Add' }))
  expect(await screen.findByText('Local question')).toBeVisible()
  await user.click(add)
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Back' })
  )
  rerender(
    view('[{"id":2,"question":"Server question","answer":"Server answer"}]')
  )
  expect(screen.getByText('Local question')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Save Settings' })).toBeEnabled()
  client.clear()
})
