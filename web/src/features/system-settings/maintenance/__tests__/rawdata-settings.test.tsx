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
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { toast } from 'sonner'
import { beforeEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { RawdataFiles } from '../rawdata-files'
import type { RawdataFile } from '../rawdata-files-api'
import { rawdataDefaults } from '../rawdata-settings'
import { RawdataSettingsSection } from '../rawdata-settings-section'

function Fixture(props: { value: string }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <RawdataSettingsSection value={props.value} />
      </SettingsPageProvider>
    </>
  )
}

function renderSettings(value = JSON.stringify(rawdataDefaults)) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <Fixture value={value} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/option/rawdata/files') {
      return {
        data: { success: true, data: { items: [], total: 0, total_size: 0 } },
      }
    }
    if (url === '/api/group/') {
      return { data: { success: true, data: ['vip', 'default'] } }
    }
    if (url === '/api/channel/models_enabled') {
      return { data: { success: true, data: ['alias', 'other-model'] } }
    }
    return {
      data: {
        success: true,
        data: { items: [{ id: 13, username: 'excluded-user' }], total: 1 },
      },
    }
  })
  vi.spyOn(api, 'put').mockResolvedValue({ data: { success: true } })
})

function renderFiles() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <RawdataFiles />
    </QueryClientProvider>
  )
}

const fileFixtures: RawdataFile[] = [1, 2].map((id) => ({
  id: `2026-11-17/rawdata-08000${id}.000000001-${id}1111111-1111-4111-8111-111111111111.json`,
  name: `rawdata-08000${id}.000000001-${id}1111111-1111-4111-8111-111111111111.json`,
  size: 256,
  created_at: `2026-11-17T08:00:0${id}Z`,
}))

test('files support date filtering and server pagination without retaining hidden selections', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: { items: fileFixtures, total: 21, total_size: 512 },
    },
  })
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(
    screen.getByRole('checkbox', { name: 'Select all files on this page' })
  )
  expect(
    screen.getByRole('button', { name: 'Delete selected (2)' })
  ).toBeEnabled()
  await user.click(screen.getByRole('button', { name: 'Go to next page' }))
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith('/api/option/rawdata/files', {
      params: { date: '', p: 2, page_size: 20 },
    })
  )
  expect(
    screen.getByRole('button', { name: 'Delete selected (0)' })
  ).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Date (UTC)'), {
    target: { value: '2026-11-16' },
  })
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith('/api/option/rawdata/files', {
      params: { date: '2026-11-16', p: 1, page_size: 20 },
    })
  )
})

test('single and batch deletion require confirmation, and refresh after success', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: { items: fileFixtures, total: 2, total_size: 512 },
    },
  })
  vi.spyOn(api, 'delete').mockResolvedValue({
    data: {
      success: true,
      data: {
        deleted: fileFixtures.map((file) => file.id),
        missing: [],
        failed: [],
      },
    },
  })
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[0])
  let dialog = await screen.findByRole('alertdialog')
  expect(within(dialog).getByText(fileFixtures[0].id)).toBeInTheDocument()
  expect(within(dialog).queryByText(fileFixtures[1].id)).not.toBeInTheDocument()
  expect(api.delete).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  await user.click(
    screen.getByRole('checkbox', { name: 'Select all files on this page' })
  )
  await user.click(screen.getByRole('button', { name: 'Delete selected (2)' }))
  dialog = await screen.findByRole('alertdialog')
  expect(api.delete).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
  await waitFor(() =>
    expect(api.delete).toHaveBeenCalledWith('/api/option/rawdata/files', {
      data: { ids: fileFixtures.map((file) => file.id) },
    })
  )
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  expect(api.get).toHaveBeenCalledTimes(2)
  expect(
    screen.getByRole('button', { name: 'Delete selected (0)' })
  ).toBeDisabled()
})

test('partial deletion keeps only failed files for retry', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: { items: fileFixtures, total: 2, total_size: 512 },
    },
  })
  vi.spyOn(api, 'delete').mockResolvedValue({
    data: {
      success: true,
      data: {
        deleted: [fileFixtures[0].id],
        missing: [],
        failed: [fileFixtures[1].id],
      },
    },
  })
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(
    screen.getByRole('checkbox', { name: 'Select all files on this page' })
  )
  await user.click(screen.getByRole('button', { name: 'Delete selected (2)' }))
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    })
  )
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(
      'Could not delete 1 Rawdata files. You can retry.'
    )
  )
  const dialog = screen.getByRole('alertdialog')
  expect(within(dialog).queryByText(fileFixtures[0].id)).not.toBeInTheDocument()
  expect(within(dialog).getByText(fileFixtures[1].id)).toBeInTheDocument()
})

test('download uses the saved blob and file name without JSON conversion', async () => {
  const user = userEvent.setup()
  const body = new Blob(['{  "Request": {"integer":9007199254740993} }\n'], {
    type: 'application/json',
  })
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url === '/api/option/rawdata/file') return { data: body }
    return {
      data: {
        success: true,
        data: { items: fileFixtures, total: 2, total_size: 512 },
      },
    }
  })
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:rawdata-test'),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  })
  const click = vi
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe(fileFixtures[0].name)
      expect(this.href).toBe('blob:rawdata-test')
    })
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(screen.getAllByRole('button', { name: 'Download' })[0])
  await waitFor(() => expect(click).toHaveBeenCalledOnce())
  expect(URL.createObjectURL).toHaveBeenCalledWith(body)
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:rawdata-test')
})

test('a failed deletion keeps the confirmation and selection available for retry', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: { items: fileFixtures, total: 2, total_size: 512 },
    },
  })
  vi.spyOn(api, 'delete').mockResolvedValue({
    data: { success: false, message: 'Failed to delete Rawdata files' },
  })
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(screen.getAllByRole('button', { name: 'Delete' })[0])
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    })
  )
  await waitFor(() => expect(toast.error).toHaveBeenCalled())
  expect(
    within(screen.getByRole('alertdialog')).getByText(fileFixtures[0].id)
  ).toBeInTheDocument()
  expect(
    within(screen.getByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    })
  ).toBeEnabled()
  expect(api.get).toHaveBeenCalledOnce()
})

test('download errors are shown without creating a downloadable error file', async () => {
  const user = userEvent.setup()
  const text = JSON.stringify({
    success: false,
    message: 'Rawdata file no longer exists',
  })
  const body = new Blob([text], { type: 'application/json' })
  // jsdom does not provide Blob.text; browsers do.
  Object.defineProperty(body, 'text', { value: async () => text })
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url === '/api/option/rawdata/file') {
      throw { isAxiosError: true, response: { status: 404, data: body } }
    }
    return {
      data: {
        success: true,
        data: { items: fileFixtures, total: 2, total_size: 512 },
      },
    }
  })
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(),
  })
  vi.spyOn(toast, 'error').mockImplementation(() => 1)
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(screen.getAllByRole('button', { name: 'Download' })[0])
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith('Rawdata file no longer exists')
  )
  expect(URL.createObjectURL).not.toHaveBeenCalled()
})

test('enabling logging without groups and models prevents saving', async () => {
  const user = userEvent.setup()
  renderSettings()
  await user.click(
    screen.getByRole('switch', { name: 'Enable Rawdata logging' })
  )
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  expect(
    await screen.findAllByText(
      'Select at least one group and one model for Rawdata logging'
    )
  ).toHaveLength(2)
  expect(
    screen.getByRole('combobox', { name: 'Recorded groups' })
  ).toHaveAttribute('aria-invalid', 'true')
  expect(
    screen.getByRole('combobox', { name: 'Recorded models' })
  ).toHaveAttribute('aria-invalid', 'true')
  expect(api.put).not.toHaveBeenCalled()
})

test('group, model and excluded user selections save as one atomic configuration', async () => {
  const user = userEvent.setup()
  renderSettings()
  await user.click(
    screen.getByRole('switch', { name: 'Enable Rawdata logging' })
  )
  const groups = screen.getByRole('combobox', { name: 'Recorded groups' })
  await user.type(groups, 'vip,')
  await user.keyboard('{Escape}')
  const models = screen.getByRole('combobox', { name: 'Recorded models' })
  await user.type(models, 'alias,')
  await user.keyboard('{Escape}')
  await user.click(screen.getByRole('combobox', { name: 'Excluded users' }))
  await user.click(
    await screen.findByRole('option', { name: 'excluded-user (#13)' })
  )
  await user.keyboard('{Escape}')
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith('/api/option/', {
      key: 'rawdata_setting.config',
      value: JSON.stringify({
        ...rawdataDefaults,
        enabled: true,
        groups: ['vip'],
        models: ['alias'],
        excluded_user_ids: [13],
      }),
    })
  )
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeDisabled()
  )
})

test('failed save keeps edits available and reset restores persisted selections', async () => {
  vi.mocked(api.put).mockResolvedValue({
    data: { success: false, message: 'Unable to save' },
  })
  const user = userEvent.setup()
  renderSettings(
    JSON.stringify({ ...rawdataDefaults, groups: ['vip'], models: ['alias'] })
  )
  await user.click(
    screen.getByRole('switch', { name: 'Enable Rawdata logging' })
  )
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1))
  expect(
    screen.getByRole('switch', { name: 'Enable Rawdata logging' })
  ).toBeChecked()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save Changes' })).toBeEnabled()
  )
  await user.click(screen.getByRole('button', { name: 'Reset' }))
  expect(
    screen.getByRole('switch', { name: 'Enable Rawdata logging' })
  ).not.toBeChecked()
})

test('invalid body size cannot be saved and invalid stored settings show an alert', async () => {
  const user = userEvent.setup()
  renderSettings('not-json')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Invalid Rawdata settings'
  )
  fireEvent.change(
    screen.getByRole('spinbutton', { name: 'Maximum body size (MiB)' }),
    { target: { value: '1025' } }
  )
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  expect(api.put).not.toHaveBeenCalled()
})
