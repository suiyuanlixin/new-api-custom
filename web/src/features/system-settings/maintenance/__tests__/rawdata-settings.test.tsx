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

import { TooltipProvider } from '@/components/ui/tooltip'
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
    if (url === '/api/option/rawdata/users') {
      return {
        data: {
          success: true,
          data: { items: [], total: 0, page: 1, page_size: 20 },
        },
      }
    }
    if (url === '/api/option/rawdata/files') {
      return {
        data: {
          success: true,
          data: { models: [], items: [], total: 0, total_size: 0 },
        },
      }
    }
    if (url === '/api/group/') {
      return { data: { success: true, data: ['vip', 'default'] } }
    }
    if (url === '/api/channel/models_enabled') {
      return { data: { success: true, data: ['alias', 'other-model'] } }
    }
    throw new Error(`Unexpected URL: ${url}`)
  })
  vi.spyOn(api, 'put').mockResolvedValue({ data: { success: true } })
})

function renderFiles() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <RawdataFiles />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

const fileFixtures: RawdataFile[] = [1, 2].map((id) => ({
  id: `2026-11-17/rawdata-08000${id}.000000001-${id}1111111-1111-4111-8111-111111111111.json`,
  name: `rawdata-08000${id}.000000001-${id}1111111-1111-4111-8111-111111111111.json`,
  model: id === 1 ? 'vendor/model' : 'other',
  size: 256,
  created_at: `2026-11-17T08:00:0${id}Z`,
}))

test('files support date filtering and server pagination without retaining hidden selections', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: {
        models: ['vendor/model', 'other'],
        items: fileFixtures,
        total: 21,
        total_size: 512,
      },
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
      params: { model: '', date: '', p: 2, page_size: 20 },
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
      params: { model: '', date: '2026-11-16', p: 1, page_size: 20 },
    })
  )
})

test('model filter sizes to its label and uses readable dropdown text', async () => {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: {
        models: ['vendor/model'],
        items: fileFixtures,
        total: 2,
        total_size: 512,
      },
    },
  })
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  const trigger = screen.getByRole('combobox', { name: 'Model' })
  expect(trigger).toHaveClass('w-auto', 'max-w-full')
  expect(trigger).not.toHaveClass('w-56', 'sm:w-56')
  await userEvent.setup().click(trigger)
  const option = screen.getByRole('option', { name: 'vendor/model' })
  expect(within(option).getByText('vendor/model').parentElement).toHaveClass(
    'text-sm'
  )
})

test('model filtering lists only recorded models, resets the page and clears hidden selections', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: {
        models: ['vendor/model', 'other'],
        items: fileFixtures,
        total: 21,
        total_size: 512,
      },
    },
  })
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(screen.getByRole('button', { name: 'Go to next page' }))
  await user.click(
    screen.getByRole('checkbox', { name: 'Select all files on this page' })
  )
  await user.click(screen.getByRole('combobox', { name: 'Model' }))
  expect(
    screen
      .getAllByRole('option')
      .map((option) => option.getAttribute('aria-label'))
  ).toEqual(['vendor/model', 'other'])
  await user.type(screen.getByPlaceholderText('Search models...'), 'vendor/')
  expect(
    screen.queryByRole('option', { name: 'other' })
  ).not.toBeInTheDocument()
  await user.keyboard('{ArrowDown}{Enter}')
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith('/api/option/rawdata/files', {
      params: { date: '', model: 'vendor/model', p: 1, page_size: 20 },
    })
  )
  expect(
    screen.getByRole('button', { name: 'Delete selected (0)' })
  ).toBeDisabled()
  expect(api.get).not.toHaveBeenCalledWith('/api/channel/models_enabled')
  await user.click(screen.getByRole('button', { name: 'Reset' }))
  await waitFor(() =>
    expect(screen.getByRole('combobox', { name: 'Model' })).toHaveTextContent(
      'Model'
    )
  )
})

test('deleting the last file of a selected model removes its option and resets the filter', async () => {
  const user = userEvent.setup()
  let items = [fileFixtures[0]]
  vi.mocked(api.get).mockImplementation(async () => ({
    data: {
      success: true,
      data: {
        models: items.map((file) => file.model),
        items,
        total: items.length,
        total_size: items.length * 256,
      },
    },
  }))
  vi.spyOn(api, 'delete').mockImplementation(async () => {
    items = []
    return {
      data: {
        success: true,
        data: { deleted: [fileFixtures[0].id], missing: [], failed: [] },
      },
    }
  })
  renderFiles()
  await screen.findByText(fileFixtures[0].name)
  await user.click(screen.getByRole('combobox', { name: 'Model' }))
  await user.click(screen.getByRole('option', { name: 'vendor/model' }))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  )
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', {
      name: 'Delete',
    })
  )
  await screen.findByText('No Rawdata files')
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith('/api/option/rawdata/files', {
      params: { date: '', model: '', p: 1, page_size: 20 },
    })
  )
  await user.click(screen.getByRole('combobox', { name: 'Model' }))
  expect(
    screen.queryByRole('option', { name: 'vendor/model' })
  ).not.toBeInTheDocument()
  expect(screen.getByText('No model found.')).toBeInTheDocument()
})

test('long model and file names remain available in the shared tooltip', async () => {
  const user = userEvent.setup()
  const model = `vendor/${'long-model-name-'.repeat(10)}preview`
  const file = { ...fileFixtures[0], model }
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: { models: [model], items: [file], total: 1, total_size: 256 },
    },
  })
  renderFiles()
  const label = await screen.findByText(model)
  await user.hover(label)
  expect(
    await screen.findByText(model, {
      selector: '[data-slot="tooltip-content"]',
    })
  ).toBeVisible()
  await user.unhover(label)
  await waitFor(() =>
    expect(
      screen.queryByText(model, { selector: '[data-slot="tooltip-content"]' })
    ).not.toBeInTheDocument()
  )
  await user.hover(screen.getByText(file.name))
  expect(
    await screen.findByText(file.name, {
      selector: '[data-slot="tooltip-content"]',
    })
  ).toBeVisible()
})

test('single and batch deletion require confirmation, and refresh after success', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: {
        models: ['vendor/model', 'other'],
        items: fileFixtures,
        total: 2,
        total_size: 512,
      },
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

test('standard pagination supports direct page navigation and changing the page size', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: {
        models: ['vendor/model', 'other'],
        items: fileFixtures,
        total: 45,
        total_size: 512,
      },
    },
  })
  renderFiles()
  const pagination = within(
    await screen.findByRole('navigation', { name: 'Page' })
  )
  await user.click(pagination.getByRole('button', { name: /^Go to page 3/ }))
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith('/api/option/rawdata/files', {
      params: { model: '', date: '', p: 3, page_size: 20 },
    })
  )
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Go to next page' })
    ).toBeDisabled()
  )
  await user.click(screen.getByRole('button', { name: 'Go to first page' }))
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Go to previous page' })
    ).toBeDisabled()
  )
  await user.click(
    screen.getByRole('checkbox', { name: 'Select all files on this page' })
  )
  await user.click(screen.getByRole('combobox', { name: 'Rows per page' }))
  await user.click(screen.getByRole('option', { name: '10' }))
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith('/api/option/rawdata/files', {
      params: { model: '', date: '', p: 1, page_size: 10 },
    })
  )
  expect(
    screen.getByRole('button', { name: 'Delete selected (0)' })
  ).toBeDisabled()
})

test('partial deletion keeps only failed files for retry', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: {
        models: ['vendor/model', 'other'],
        items: fileFixtures,
        total: 2,
        total_size: 512,
      },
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

test('JSONL downloads directly with its saved bytes and file name, including when multiple files are selected', async () => {
  const user = userEvent.setup()
  const file = {
    ...fileFixtures[0],
    id: `${fileFixtures[0].id}l`,
    name: `${fileFixtures[0].name}l`,
  }
  const body = new Blob(
    [
      '{"Request":{"integer":9007199254740993}}\n{"Response":{"text":"second call"}}\n',
    ],
    {
      type: 'application/x-ndjson',
    }
  )
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url === '/api/option/rawdata/file') return { data: body }
    return {
      data: {
        success: true,
        data: {
          models: ['vendor/model', 'other'],
          items: [file, fileFixtures[1]],
          total: 2,
          total_size: 512,
        },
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
      expect(this.download).toBe(file.name)
      expect(this.href).toBe('blob:rawdata-test')
    })
  renderFiles()
  await screen.findByText(file.name)
  await user.click(
    screen.getByRole('checkbox', { name: 'Select all files on this page' })
  )
  expect(screen.queryByRole('button', { name: /ZIP/ })).not.toBeInTheDocument()
  await user.click(screen.getAllByRole('button', { name: 'Download' })[0])
  await waitFor(() => expect(click).toHaveBeenCalledOnce())
  expect(api.get).toHaveBeenLastCalledWith(
    '/api/option/rawdata/file',
    expect.objectContaining({ params: { id: file.id }, responseType: 'blob' })
  )
  expect(URL.createObjectURL).toHaveBeenCalledWith(body)
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:rawdata-test')
})

test('a failed deletion keeps the confirmation and selection available for retry', async () => {
  const user = userEvent.setup()
  vi.mocked(api.get).mockResolvedValue({
    data: {
      success: true,
      data: {
        models: ['vendor/model', 'other'],
        items: fileFixtures,
        total: 2,
        total_size: 512,
      },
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
        data: {
          models: ['vendor/model', 'other'],
          items: fileFixtures,
          total: 2,
          total_size: 512,
        },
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

test('legacy settings can switch to size-rotated JSONL and reject an invalid file size', async () => {
  const user = userEvent.setup()
  renderSettings(
    JSON.stringify({
      enabled: false,
      groups: [],
      models: [],
      max_body_mb: 64,
    })
  )
  const format = screen.getByRole('combobox', { name: 'Storage format' })
  expect(format).toHaveTextContent('JSON · one file per call')
  expect(
    screen.queryByRole('spinbutton', { name: 'JSONL file size (MiB)' })
  ).not.toBeInTheDocument()
  await user.click(format)
  await user.click(
    screen.getByRole('option', { name: 'JSONL · group by model' })
  )
  const size = screen.getByRole('spinbutton', { name: 'JSONL file size (MiB)' })
  expect(size).toHaveValue(100)
  fireEvent.change(size, { target: { value: '0' } })
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  expect(api.put).not.toHaveBeenCalled()
  fireEvent.change(size, { target: { value: '50' } })
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith('/api/option/', {
      key: 'rawdata_setting.config',
      value: JSON.stringify({
        ...rawdataDefaults,
        storage_format: 'jsonl',
        max_file_mb: 50,
      }),
    })
  )
})

test('group and model selections save as one atomic configuration', async () => {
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
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith('/api/option/', {
      key: 'rawdata_setting.config',
      value: JSON.stringify({
        ...rawdataDefaults,
        enabled: true,
        groups: ['vip'],
        models: ['alias'],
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
