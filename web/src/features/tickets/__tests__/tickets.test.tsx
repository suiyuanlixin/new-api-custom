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
  RouterContextProvider,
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
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { SectionPageLayout } from '@/components/layout'
import { api } from '@/lib/http-client'
import { useAuthStore } from '@/stores/auth-store'

import { Tickets } from '..'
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
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={cache}>
        <RouterContextProvider router={router}>
          {children}
        </RouterContextProvider>
      </QueryClientProvider>
    )
  }
  return { cache, Wrapper }
}

async function showTicketDraft(
  create: () => Promise<Ticket>,
  history = createMemoryHistory({ initialEntries: ['/?compose=true'] })
) {
  const { Wrapper } = ticketFixture()
  useAuthStore.getState().auth.setUser({ id: 23, username: 'writer', role: 1 })
  vi.spyOn(api, 'request').mockImplementation(async (config) => ({
    data: {
      success: true,
      data: config.method === 'post' ? await create() : { total: 0, items: [] },
    },
  }))
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Tickets scope='self' /> }),
    history,
  })
  await router.load()
  render(<RouterProvider router={router} />, { wrapper: Wrapper })
  return await screen.findByRole('dialog')
}

it('protects screenshot-only drafts on Back and Escape, keeping attachments when staying', async () => {
  const page = await showTicketDraft(vi.fn())
  const shot = new File(['pic'], 'clip.png', { type: 'image/png' })
  fireEvent.change(
    within(page).getByLabelText('Add screenshots', { selector: 'input' }),
    { target: { files: [shot] } }
  )
  fireEvent.click(within(page).getByRole('button', { name: 'Back' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Stay' }))
  expect(within(page).getByText('clip.png')).toBeVisible()
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  await userEvent.keyboard('{Escape}')
  fireEvent.click(await screen.findByRole('button', { name: 'Leave' }))
  await waitFor(() => expect(page).not.toBeInTheDocument())
  expect(mocks.navigate).not.toHaveBeenCalled()
})

it('does not navigate back into a ticket after leaving while the request is pending', async () => {
  let resolve!: (value: Ticket) => void
  const pending = new Promise<Ticket>((done) => {
    resolve = done
  })
  const create = vi.fn().mockReturnValue(pending)
  const page = await showTicketDraft(create)
  fireEvent.change(within(page).getByLabelText('Title'), {
    target: { value: 'Issue' },
  })
  fireEvent.change(within(page).getByLabelText('Problem description'), {
    target: { value: 'Details' },
  })
  fireEvent.click(within(page).getByRole('button', { name: 'Create ticket' }))
  await waitFor(() => expect(create).toHaveBeenCalledOnce())
  expect(
    await within(page).findByRole('button', { name: 'Creating...' })
  ).toBeDisabled()
  fireEvent.click(within(page).getByRole('button', { name: 'Back' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Leave' }))
  await waitFor(() => expect(page).not.toBeInTheDocument())
  await act(async () => resolve(deletionTickets[0]))
  expect(mocks.navigate).not.toHaveBeenCalled()
})

it('keeps a new draft after Back and Forward restore the history entry of a pending creation', async () => {
  const history = createMemoryHistory({
    initialEntries: ['/', '/?compose=true'],
  })
  let finish!: (value: Ticket) => void
  const pending = new Promise<Ticket>((resolve) => {
    finish = resolve
  })
  const page = await showTicketDraft(() => pending, history)
  fireEvent.change(within(page).getByLabelText('Title'), {
    target: { value: 'First issue' },
  })
  fireEvent.change(within(page).getByLabelText('Problem description'), {
    target: { value: 'First description' },
  })
  fireEvent.click(within(page).getByRole('button', { name: 'Create ticket' }))
  await within(page).findByRole('button', { name: 'Creating...' })
  await act(async () => history.back())
  await waitFor(() => expect(page).not.toBeInTheDocument())
  await act(async () => history.forward())
  const reopened = within(await screen.findByRole('dialog'))
  const title = reopened.getByLabelText('Title')
  fireEvent.change(title, { target: { value: 'Second issue' } })
  await act(async () => finish(deletionTickets[0]))
  expect(mocks.navigate).not.toHaveBeenCalled()
  expect(title).toHaveValue('Second issue')
})

it('opens a newly created ticket directly without a second leave prompt', async () => {
  const page = await showTicketDraft(async () => deletionTickets[0])
  fireEvent.change(within(page).getByLabelText('Title'), {
    target: { value: 'Issue' },
  })
  fireEvent.change(within(page).getByLabelText('Problem description'), {
    target: { value: 'Details' },
  })
  fireEvent.click(within(page).getByRole('button', { name: 'Create ticket' }))
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        search: { ticket: 7 },
        replace: true,
        ignoreBlocker: true,
      })
    )
  )
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
})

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
    const request = vi.spyOn(api, 'request').mockReturnValueOnce(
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

const deletionTickets: Ticket[] = [7, 8].map((id) => ({
  id,
  title: `Issue ${id}`,
  user_id: 2,
  username: 'owner',
  status: 'awaiting_staff',
  created_at: 1,
  updated_at: 1,
  message_count: 1,
}))

async function renderDeletionView(
  scope: 'admin' | 'self' | number,
  detail = false
) {
  const fixture = ticketFixture()
  useAuthStore
    .getState()
    .auth.setUser({ id: 23, role: 10, username: 'support' })
  function View() {
    const client = useTicketClient(scope)
    return detail ? (
      <TicketDetail client={client} id={7} />
    ) : (
      <SectionPageLayout fixedContent>
        <SectionPageLayout.Content>
          <TicketList client={client} onCreate={() => {}} />
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )
  }
  const router = createRouter({
    routeTree: createRootRoute({ component: View }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  await router.load()
  render(<RouterProvider router={router} />, { wrapper: fixture.Wrapper })
  await screen.findByText(detail ? /#7.*Issue 7/ : 'Issue 7')
  return fixture
}

it('confirms a row deletion, preserves it on failure, and clears only deleted ticket caches on retry', async () => {
  let items = [...deletionTickets]
  let fail = true
  const request = vi
    .spyOn(api, 'request')
    .mockImplementation(async (config) => {
      if (config.method === 'delete') {
        if (fail) throw new Error('temporarily unavailable')
        items = items.filter((ticket) => ticket.id !== 7)
        return { data: { success: true, data: 1 } }
      }
      return { data: { success: true, data: { total: items.length, items } } }
    })
  const { cache } = await renderDeletionView('admin')
  cache.setQueryData(['tickets', 23, 'self', 'thread', 7], { private: true })
  cache.setQueryData(
    ['tickets', 23, 'admin', 'image', 7, 1],
    new Blob(['deleted'])
  )
  cache.setQueryData(['tickets', 23, 'admin', 'thread', 8], { preserved: true })
  const action = screen.getByRole('button', { name: 'Delete Issue 7' })
  fireEvent.click(action)
  let dialog = await screen.findByRole('alertdialog')
  expect(dialog).toHaveTextContent('Issue 7')
  expect(dialog).toHaveTextContent('This cannot be undone.')
  expect(
    request.mock.calls.filter(([config]) => config.method === 'delete')
  ).toHaveLength(0)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  fireEvent.click(action)
  dialog = await screen.findByRole('alertdialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
  await waitFor(() =>
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeEnabled()
  )
  expect(screen.getByText('Issue 7', { selector: 'a' })).toBeInTheDocument()
  fail = false
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({ url: '/api/tickets/admin/7', method: 'delete' })
  )
  await waitFor(() =>
    expect(
      screen.queryByRole('link', { name: 'Issue 7' })
    ).not.toBeInTheDocument()
  )
  expect(screen.getByRole('link', { name: 'Issue 8' })).toBeInTheDocument()
  expect(
    cache.getQueryData(['tickets', 23, 'self', 'thread', 7])
  ).toBeUndefined()
  expect(
    cache.getQueryData(['tickets', 23, 'admin', 'image', 7, 1])
  ).toBeUndefined()
  expect(cache.getQueryData(['tickets', 23, 'admin', 'thread', 8])).toEqual({
    preserved: true,
  })
})

it('selects the current page, clears selection when paging, and deletes the confirmed IDs together', async () => {
  let deleted = false
  const request = vi
    .spyOn(api, 'request')
    .mockImplementation(async (config) => {
      if (config.method === 'post') {
        deleted = true
        return { data: { success: true, data: 2 } }
      }
      const items =
        (config.params as { p?: number } | undefined)?.p === 2
          ? [{ ...deletionTickets[0], id: 27, title: 'Issue 27' }]
          : deletionTickets
      return {
        data: {
          success: true,
          data: { total: deleted ? 0 : 21, items: deleted ? [] : items },
        },
      }
    })
  await renderDeletionView('admin')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }))
  expect(
    screen.getByRole('button', { name: 'Delete selected' })
  ).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Go to next page' }))
  await screen.findByText('Issue 27')
  expect(
    screen.queryByRole('button', { name: 'Delete selected' })
  ).not.toBeInTheDocument()
  expect(
    screen.getByRole('checkbox', { name: 'Select Issue 27' })
  ).not.toBeChecked()
  fireEvent.click(screen.getByRole('button', { name: 'Go to previous page' }))
  await screen.findByText('Issue 7')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }))
  fireEvent.click(screen.getByRole('button', { name: 'Delete selected' }))
  const dialog = await screen.findByRole('alertdialog')
  expect(dialog).toHaveTextContent('Issue 7')
  expect(dialog).toHaveTextContent('Issue 8')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/api/tickets/admin/batch/delete',
        method: 'post',
        data: { ids: [7, 8] },
      })
    )
  )
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  expect(
    screen.queryByRole('button', { name: 'Delete selected' })
  ).not.toBeInTheDocument()
})

it.each(['self', 12] as const)(
  'does not expose delete actions or selection in the %s workspace',
  async (scope) => {
    vi.spyOn(api, 'request').mockResolvedValue({
      data: { success: true, data: { total: 2, items: deletionTickets } },
    })
    await renderDeletionView(scope)
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Delete/ })
    ).not.toBeInTheDocument()
  }
)

it('can delete a closed ticket from its details and returns to the management list', async () => {
  const request = vi
    .spyOn(api, 'request')
    .mockImplementation(async (config) => ({
      data: {
        success: true,
        data:
          config.method === 'delete'
            ? 1
            : {
                ticket: { ...deletionTickets[0], status: 'closed' },
                messages: [],
              },
      },
    }))
  await renderDeletionView('admin', true)
  expect(
    screen.queryByRole('button', { name: 'Close ticket' })
  ).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Delete ticket' }))
  const dialog = await screen.findByRole('alertdialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/api/tickets/admin/7', method: 'delete' })
    )
  )
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: '/manage-tickets',
      search: { ticket: undefined },
    })
  )
})
