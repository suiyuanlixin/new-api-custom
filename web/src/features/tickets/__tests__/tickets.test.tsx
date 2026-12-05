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
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/http-client'
import { useAuthStore } from '@/stores/auth-store'

import { useTicketClient, type Ticket } from '../api'
import { TicketComposer } from '../ticket-composer'
import { TicketDetail } from '../ticket-detail'
import { TicketList } from '../ticket-list'

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), profile: vi.fn() }))
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useNavigate: () => mocks.navigate,
}))
vi.mock('@/features/profile/api', () => ({ getUserProfile: mocks.profile }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useAuthStore.getState().auth.setUser(null)
  vi.clearAllMocks()
})
function ticketFixture() {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={cache}>{children}</QueryClientProvider>
  }
  return { cache, Wrapper }
}
it('requires a title and description, keeps the draft on failure, and submits text with a private screenshot on retry', async () => {
  const { Wrapper } = ticketFixture()
  const submit = vi
    .fn<(form: FormData) => Promise<void>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(undefined)
  render(<TicketComposer creating submit={submit} />, {
    wrapper: Wrapper,
  })
  const title = screen.getByLabelText('Title')
  const body = screen.getByLabelText('Problem description')
  const create = screen.getByRole('button', { name: 'Create ticket' })
  fireEvent.click(create)
  await screen.findByRole('alert')
  expect(submit).not.toHaveBeenCalled()
  fireEvent.change(title, { target: { value: '  Cannot connect  ' } })
  fireEvent.change(body, { target: { value: 'details' } })
  const input = screen.getByLabelText('Add screenshots', { selector: 'input' })
  const file = new File(['screenshot'], 'issue.png', { type: 'image/png' })
  fireEvent.change(input, { target: { files: [file] } })
  fireEvent.click(create)
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(create).toBeEnabled())
  expect(body).toHaveValue('details')
  expect(screen.getByText('issue.png')).toBeInTheDocument()
  fireEvent.click(create)
  await waitFor(() => expect(body).toHaveValue(''))
  const payload = submit.mock.calls[1][0]
  expect(payload.get('title')).toBe('Cannot connect')
  expect(payload.get('body')).toBe('details')
  expect((payload.get('images') as File).size).toBe(file.size)
})
it('allows a screenshot-only reply but rejects a fourth attachment', async () => {
  const { Wrapper } = ticketFixture()
  const submit = vi.fn().mockResolvedValue(undefined)
  render(<TicketComposer submit={submit} />, { wrapper: Wrapper })
  const picker = screen.getByLabelText('Add screenshots', { selector: 'input' })
  const shot = new File(['pic'], 'clip.png', { type: 'image/png' })
  fireEvent.change(picker, { target: { files: [shot, shot, shot, shot] } })
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Attach up to 3 screenshots per message.'
  )
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }))
  await waitFor(() =>
    expect(
      screen.getByLabelText('Reply to ticket', { selector: 'textarea' })
    ).toHaveAttribute('aria-invalid', 'true')
  )
  expect(submit).not.toHaveBeenCalled()
  fireEvent.change(picker, { target: { files: [shot] } })
  fireEvent.click(screen.getByRole('button', { name: 'Send reply' }))
  await waitFor(() => expect(submit).toHaveBeenCalledOnce())
  expect(submit.mock.calls[0][0].get('body')).toBe('')
})
it('discards management threads and image data on a denied request, without clearing personal tickets', async () => {
  const { cache, Wrapper } = ticketFixture()
  const user = {
    id: 23,
    role: 10,
    username: 'support',
    permissions: { admin_permissions: { ticket: { manage: true } } },
  }
  useAuthStore.getState().auth.setUser(user)
  const scoped = ['tickets', 23, 'admin']
  cache.setQueryData([...scoped, 'thread', 1], 'confidential')
  cache.setQueryData([...scoped, 'image', 1, 4], new Blob(['screenshot']))
  cache.setQueryData(['tickets', 23, 'self', 'list'], 'personal')
  const forbidden = Object.assign(new Error('Forbidden'), {
    response: { status: 403 },
  })
  vi.spyOn(api, 'request').mockRejectedValue(forbidden)
  mocks.profile.mockResolvedValue({ success: true, data: user })
  const { result } = renderHook(() => useTicketClient('admin'), {
    wrapper: Wrapper,
  })
  await act(async () => {
    await expect(
      result.current.request('/1/attachments/4', { responseType: 'blob' })
    ).rejects.toBe(forbidden)
  })
  expect(cache.getQueriesData({ queryKey: scoped })).toHaveLength(0)
  expect(cache.getQueryData(['tickets', 23, 'self', 'list'])).toBe('personal')
  expect(
    useAuthStore.getState().auth.user?.permissions?.admin_permissions?.ticket
      .manage
  ).toBe(false)
  expect(mocks.navigate).toHaveBeenCalledWith({ to: '/403', replace: true })
})

it.each(['list', 'thread'] as const)(
  'revalidates a cached management %s before displaying any ticket data',
  async (view) => {
    const { cache, Wrapper } = ticketFixture()
    useAuthStore
      .getState()
      .auth.setUser({ id: 23, role: 10, username: 'support' })
    const cached: Ticket = {
      id: 7,
      title: 'Previously visible title',
      user_id: 2,
      username: 'owner',
      status: 'awaiting_staff',
      created_at: 1,
      updated_at: 1,
      message_count: 1,
    }
    const refreshed = { ...cached, title: 'Currently authorized title' }
    const base = ['tickets', 23, 'admin']
    cache.setQueryDefaults(base, { staleTime: 60_000 })
    if (view === 'list') {
      cache.setQueryData(
        [...base, 'list', 'awaiting_staff', '', { pageIndex: 0, pageSize: 20 }],
        { total: 1, items: [cached] }
      )
    } else {
      cache.setQueryData([...base, 'thread', 7], {
        pages: [{ ticket: cached, messages: [] }],
        pageParams: [0],
      })
    }
    let finish!: () => void
    const pending = new Promise<void>((resolve) => {
      finish = resolve
    })
    const request = vi
      .spyOn(api, 'request')
      .mockReturnValueOnce(
        pending.then(() => ({
          data: {
            success: true,
            data:
              view === 'list'
                ? { total: 1, items: [refreshed] }
                : { ticket: refreshed, messages: [] },
          },
        }))
      )
    function ManagementView() {
      const client = useTicketClient('admin')
      return view === 'list' ? (
        <TicketList client={client} onCreate={() => {}} />
      ) : (
        <TicketDetail client={client} id={7} />
      )
    }
    const router = createRouter({
      routeTree: createRootRoute({ component: ManagementView }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
    await router.load()
    render(<RouterProvider router={router} />, { wrapper: Wrapper })
    await waitFor(() => expect(request).toHaveBeenCalledOnce())
    expect(
      screen.queryByText(/Previously visible title/)
    ).not.toBeInTheDocument()
    await act(async () => {
      finish()
    })
    expect(
      await screen.findByText(/Currently authorized title/)
    ).toBeInTheDocument()
  }
)
