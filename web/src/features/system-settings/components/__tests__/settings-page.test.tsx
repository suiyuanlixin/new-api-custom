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
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { resetAfterSettingsSave } from '../../hooks/use-reset-form'
import { useSettingsForm } from '../../hooks/use-settings-form'
import { SettingsPage, SettingsPageFrame } from '../settings-page'
import { SettingsPageFormActions } from '../settings-page-context'

function SiteEditor(props: {
  saved: { title: string; description: string }
  save: (data: { title: string; description: string }) => Promise<void>
}) {
  const { form, handleSubmit, handleReset, isDirty, isSubmitting } =
    useSettingsForm({
      defaultValues: props.saved,
      onSubmit: props.save,
    })
  return (
    <SettingsPageFrame title='Site'>
      <SettingsPageFormActions
        onSave={handleSubmit}
        onReset={handleReset}
        isSaveDisabled={!isDirty}
        isSaving={isSubmitting}
      />
      <input aria-label='Title' {...form.register('title')} />
      <input aria-label='Description' {...form.register('description')} />
    </SettingsPageFrame>
  )
}

it('keeps one reachable set of actions and merges a settings refresh into unedited fields only', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  const view = render(
    <SiteEditor saved={{ title: 'A', description: 'B' }} save={save} />
  )
  const title = screen.getByLabelText('Title')
  await user.type(title, ' draft')
  view.rerender(
    <SiteEditor saved={{ title: 'C', description: 'D' }} save={save} />
  )
  expect(title).toHaveValue('A draft')
  expect(screen.getByLabelText('Description')).toHaveValue('D')
  const action = screen.getByRole('button', { name: 'Save Changes' })
  expect(action).toBeEnabled()
  expect(action.closest('[data-slot=page-header]')).toHaveAttribute(
    'data-sticky',
    'true'
  )
  await user.click(screen.getByRole('button', { name: 'Reset' }))
  expect(title).toHaveValue('C')
  expect(action).toBeDisabled()
})

it('does not lose a later edit while saving an earlier value', async () => {
  let finish!: () => void
  const save = vi.fn().mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve
    })
  )
  const user = userEvent.setup()
  render(<SiteEditor saved={{ title: 'A', description: 'B' }} save={save} />)
  const title = screen.getByLabelText('Title')
  await user.type(title, ' first')
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
  await user.type(title, ' more')
  await act(async () => finish())
  expect(title).toHaveValue('A first more')
  expect(screen.getByRole('button', { name: 'Save Changes' })).toBeEnabled()
  await user.click(screen.getByRole('button', { name: 'Reset' }))
  expect(title).toHaveValue('A first')
})

it('preserves edited arrays as a whole and adopts normalized arrays and nested defaults on save', () => {
  const original = {
    rules: { enabled: false, names: ['a', 'b'], codes: [502, 500] },
  }
  const { result } = renderHook(() => useForm({ defaultValues: original }))
  const submitted = JSON.stringify(result.current.getValues())
  const saved = {
    rules: { enabled: true, names: ['a', 'b'], codes: [500, 502] },
  }
  act(() => {
    result.current.setValue('rules.names', ['b'])
    resetAfterSettingsSave(result.current, submitted, saved)
  })
  expect(result.current.getValues()).toEqual({
    rules: { enabled: true, names: ['b'], codes: [500, 502] },
  })
  act(() => result.current.reset())
  expect(result.current.getValues()).toEqual(saved)
})

it('reports a failed settings refresh without discarding the current edits', async () => {
  const response = {
    success: true,
    data: [{ key: 'siteName', value: 'Studio' }],
  }
  const get = vi
    .spyOn(api, 'get')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValue({ data: response })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['system-options'], response)
  const root = createRootRoute({
    component: () => (
      <SettingsPage
        routePath='__root__'
        defaultSection='site'
        defaultSettings={{ siteName: '' }}
        getSectionMeta={() => ({ titleKey: 'Site information' })}
        getSectionContent={(_, settings) => (
          <input aria-label='Site name' defaultValue={settings.siteName} />
        )}
      />
    ),
  })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const user = userEvent.setup()
  try {
    await router.load()
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )
    const input = await screen.findByRole('textbox', { name: 'Site name' })
    expect(input).toHaveValue('Studio')
    await user.type(input, ' West')
    await act(() => client.invalidateQueries({ queryKey: ['system-options'] }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Refresh failed')
    await user.click(within(alert).getByRole('button', { name: 'Retry' }))
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    )
    expect(
      await screen.findByRole('textbox', { name: 'Site name' })
    ).toHaveValue('Studio West')
  } finally {
    client.clear()
    get.mockRestore()
  }
})
