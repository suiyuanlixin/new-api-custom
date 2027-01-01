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
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { ModelSquareOrderDialog } from '../components/dialogs/model-square-order-dialog'

const alpha = { model_name: 'alpha', requests: 8, tokens: 100 }
const beta = { model_name: 'beta', requests: 0, tokens: 0 }
const gamma = { model_name: 'gamma', requests: 3, tokens: 9000 }

function mockApi(
  saved: Record<string, string> | Promise<Record<string, string>> = {},
  usage = (_days: number): (typeof alpha)[] | Promise<(typeof alpha)[]> => [
    alpha,
    beta,
    gamma,
  ]
) {
  vi.spyOn(api, 'get').mockImplementation(async (url, config) => {
    if (url === '/api/option/') {
      const data = Object.entries(await saved).map(([key, value]) => ({
        key,
        value,
      }))
      return { data: { success: true, data } }
    }
    if (url === '/api/models/square_usage') {
      return {
        data: {
          success: true,
          data: await usage(
            (config?.params as { days: number } | undefined)?.days ?? 7
          ),
        },
      }
    }
    throw new Error(`Unexpected API call: ${url}`)
  })
  return vi.spyOn(api, 'patch').mockResolvedValue({ data: { success: true } })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const clients: QueryClient[] = []
function renderDialog(onOpenChange = vi.fn(), initiallyOpen = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  clients.push(client)
  const dialog = (open: boolean) => (
    <QueryClientProvider client={client}>
      <ModelSquareOrderDialog open={open} onOpenChange={onOpenChange} />
    </QueryClientProvider>
  )
  const view = render(dialog(initiallyOpen))
  return (open: boolean) => view.rerender(dialog(open))
}

function previewRows() {
  return within(
    screen.getByRole('list', { name: 'Site-wide usage preview' })
  ).getAllByRole('listitem')
}

afterEach(() => {
  clients.splice(0).forEach((client) => client.clear())
  vi.restoreAllMocks()
})

describe('model square recommendation settings', () => {
  it('waits for saved options and treats the legacy list as independent pins', async () => {
    const { promise, resolve } = deferred<Record<string, string>>()
    mockApi(promise)
    const setOpen = renderDialog(vi.fn(), false)
    expect(api.get).not.toHaveBeenCalled()

    setOpen(true)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    resolve({
      'model_square_setting.sort_mode': 'manual',
      'model_square_setting.sort_models': '["beta","gamma","beta"]',
    })
    expect(
      await screen.findByRole('button', { name: 'Remove beta' })
    ).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Remove beta' })).toHaveLength(
      1
    )
    expect(screen.queryByText('Manual order')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Period' })).toHaveTextContent(
      'Last 7 days'
    )
    expect(screen.getByRole('combobox', { name: 'Rank by' })).toHaveTextContent(
      'Tokens'
    )
    expect(
      screen.getByRole('spinbutton', { name: 'Number of models' })
    ).toHaveValue(3)
    await screen.findByRole('list', { name: 'Site-wide usage preview' })
    expect(previewRows()[0]).toHaveTextContent(/^gamma.*9K$/)
  })

  it('saves only changes in one request, independently of the ranking preview', async () => {
    const patch = mockApi()
    const success = vi.spyOn(toast, 'success')
    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderDialog(onOpenChange)

    await user.click(await screen.findByRole('combobox', { name: 'Rank by' }))
    await user.click(await screen.findByRole('option', { name: 'Requests' }))
    const count = screen.getByRole('spinbutton', { name: 'Number of models' })
    await user.clear(count)
    expect(count).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await user.type(count, '1')
    await user.type(
      screen.getByRole('combobox', { name: 'Pinned recommendations' }),
      'alpha'
    )
    await user.click(await screen.findByRole('option', { name: 'alpha' }))
    expect(screen.getByRole('button', { name: 'Remove alpha' })).toBeVisible()
    expect(previewRows()).toHaveLength(1)
    expect(previewRows()[0]).toHaveTextContent(/^alpha.*8$/)
    expect(patch).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(patch).toHaveBeenCalledExactlyOnceWith(
      '/api/option/model_square_order',
      {
        options: {
          'model_square_setting.sort_metric': 'requests',
          'model_square_setting.sort_limit': '1',
          'model_square_setting.sort_models': '["alpha"]',
        },
      }
    )
    expect(success).toHaveBeenCalledExactlyOnceWith(
      'Setting updated successfully'
    )
  })

  it('caps a legacy setting at three and prevents saving four', async () => {
    const patch = mockApi({ 'model_square_setting.sort_limit': '10' }, () => [
      alpha,
      { ...beta, tokens: 50 },
      gamma,
      { model_name: 'delta', requests: 2, tokens: 80 },
    ])
    const user = userEvent.setup()
    renderDialog()

    const count = await screen.findByRole('spinbutton', {
      name: 'Number of models',
    })
    expect(count).toHaveValue(3)
    expect(count).toHaveAttribute('max', '3')
    await screen.findByRole('list', { name: 'Site-wide usage preview' })
    expect(previewRows()).toHaveLength(3)
    expect(previewRows()[2]).toHaveTextContent(/^delta.*80$/)

    await user.clear(count)
    await user.type(count, '4')
    expect(count).toHaveAccessibleDescription(
      'Enter a whole number from 1 to 3.'
    )
    expect(count).toHaveAttribute('aria-invalid', 'true')
    const save = screen.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    await user.click(save)
    expect(patch).not.toHaveBeenCalled()
  })

  it('does not show the previous period while the new preview is loading', async () => {
    const { promise, resolve } = deferred<(typeof alpha)[]>()
    const patch = mockApi({}, (days) =>
      days === 30 ? promise : [alpha, beta, gamma]
    )
    const user = userEvent.setup()
    renderDialog()
    await screen.findByRole('list', { name: 'Site-wide usage preview' })
    expect(previewRows()[0]).toHaveTextContent('gamma')
    await user.click(screen.getByRole('combobox', { name: 'Period' }))
    await user.click(
      await screen.findByRole('option', { name: 'Last 30 days' })
    )
    expect(screen.getByText('Loading...')).toBeVisible()
    expect(
      screen.queryByRole('list', { name: 'Site-wide usage preview' })
    ).not.toBeInTheDocument()
    resolve([{ ...alpha, tokens: 400 }])
    await screen.findByRole('list', { name: 'Site-wide usage preview' })
    expect(previewRows()[0]).toHaveTextContent('alpha400')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(patch).toHaveBeenCalledExactlyOnceWith(
        '/api/option/model_square_order',
        {
          options: { 'model_square_setting.sort_days': '30' },
        }
      )
    )
  })

  it('keeps a failed draft so it can be saved again', async () => {
    const patch = mockApi()
    patch.mockResolvedValueOnce({
      data: { success: false, message: 'Invalid model square order setting' },
    })
    const error = vi.spyOn(toast, 'error')
    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    renderDialog(onOpenChange)
    const count = await screen.findByRole('spinbutton', {
      name: 'Number of models',
    })
    await user.clear(count)
    await user.type(count, '2')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(error).toHaveBeenCalledExactlyOnceWith(
        'Invalid model square order setting'
      )
    )
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(count).toHaveValue(2)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(patch).toHaveBeenCalledTimes(2)
    expect(patch).toHaveBeenLastCalledWith('/api/option/model_square_order', {
      options: { 'model_square_setting.sort_limit': '2' },
    })
  })

  it('keeps Back disabled until the recommendation settings are saved', async () => {
    const pending = deferred<void>()
    mockApi().mockImplementationOnce(async () => {
      await pending.promise
      return { data: { success: true } }
    })
    const close = vi.fn()
    const user = userEvent.setup()
    renderDialog(close)
    const count = await screen.findByRole('spinbutton', {
      name: 'Number of models',
    })
    await user.clear(count)
    await user.type(count, '2')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const back = screen.getByRole('button', { name: 'Back' })
    await waitFor(() => expect(back).toBeDisabled())
    await user.click(back)
    expect(close).not.toHaveBeenCalled()
    pending.resolve()
    await waitFor(() => expect(close).toHaveBeenCalledExactlyOnceWith(false))
  })

  it('discards unsaved settings on Back without clearing saved pins', async () => {
    const patch = mockApi(
      { 'model_square_setting.sort_models': '["beta"]' },
      () => [beta]
    )
    const user = userEvent.setup()
    const setOpen = renderDialog()
    expect(
      await screen.findByText('No usage data for this period and metric.')
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Remove beta' }))
    expect(
      screen.queryByRole('button', { name: 'Remove beta' })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    setOpen(false)
    setOpen(true)
    expect(
      await screen.findByRole('button', { name: 'Remove beta' })
    ).toBeVisible()
    expect(patch).not.toHaveBeenCalled()
  })
})
