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
  createRoute,
  createRouter,
  RouterContextProvider,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, assert, expect, it, vi } from 'vitest'

import { Route as ChatRoute } from '@/routes/_authenticated/chat/$chatId'
import { useAuthStore } from '@/stores/auth-store'

import { Playground } from '..'
import { PlaygroundChat } from '../components/chat/playground-chat'
import { saveMessages } from '../lib/storage/storage'

afterEach(() => {
  useAuthStore.getState().auth.reset()
  localStorage.clear()
})

function renderPlayground() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: 0 },
    },
  })
  client.setQueryData(
    ['playground-groups'],
    [{ value: 'default', label: 'default' }]
  )
  client.setQueryData(
    ['playground-models', 'default'],
    [{ value: 'gpt-4o', label: 'gpt-4o' }]
  )
  render(
    <QueryClientProvider client={client}>
      <Playground />
    </QueryClientProvider>
  )
}

const questions = Array.from({ length: 49 }, (_, index) => ({
  key: `question-${index}`,
  from: 'user' as const,
  versions: [{ id: 'a', content: `Question-${index}` }],
}))

it('preserves an edit on unrelated message updates and asks before switching edits or submitting over later messages', async () => {
  const user = userEvent.setup()
  const onEditMessage = vi.fn()
  const onSaveEditAndSubmit = vi.fn()
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  function chat(count: number) {
    return (
      <RouterContextProvider router={router}>
        <PlaygroundChat
          editingKey={questions[0].key}
          messages={questions.slice(0, count)}
          onEditMessage={onEditMessage}
          onSaveEditAndSubmit={onSaveEditAndSubmit}
        />
      </RouterContextProvider>
    )
  }
  const view = render(chat(2))
  const text = screen.getByRole('textbox', { name: 'Edit' })
  await user.paste('draft')
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
  )
  view.rerender(chat(3))
  expect(text).toHaveTextContent('draft')
  await user.click(screen.getAllByRole('button', { name: 'Edit' })[0])
  expect(onEditMessage).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Stay' }))
  expect(text).toHaveTextContent('draft')
  await user.click(screen.getByRole('button', { name: 'Save & Submit' }))
  expect(onSaveEditAndSubmit).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect(onSaveEditAndSubmit).toHaveBeenCalledOnce()
  expect(onSaveEditAndSubmit).toHaveBeenCalledWith(
    expect.stringContaining('draft')
  )
})

it('reveals older messages in pages while keeping the current history accessible', async () => {
  const user = userEvent.setup()
  render(<PlaygroundChat messages={questions} />)
  expect(await screen.findByText('Question-25')).toBeVisible()
  expect(screen.queryByText('Question-24')).not.toBeInTheDocument()
  await user.click(
    screen.getByRole('button', { name: 'Load earlier messages' })
  )
  expect(screen.getByText('Question-1')).toBeVisible()
  expect(screen.queryByText('Question-0')).not.toBeInTheDocument()
  await user.click(
    screen.getByRole('button', { name: 'Load earlier messages' })
  )
  expect(screen.getByText('Question-0')).toBeVisible()
  expect(screen.getByText('Question-48')).toBeVisible()
  expect(
    screen.queryByRole('button', { name: 'Load earlier messages' })
  ).not.toBeInTheDocument()
})

it('keeps expanded history visible after removing its first message', async () => {
  const user = userEvent.setup()
  const view = render(<PlaygroundChat messages={questions} />)
  await user.click(
    await screen.findByRole('button', { name: 'Load earlier messages' })
  )
  expect(screen.getByText('Question-1')).toBeVisible()
  view.rerender(
    <PlaygroundChat
      messages={questions.filter((q) => q.key !== 'question-1')}
    />
  )
  expect(screen.getByText('Question-2')).toBeVisible()
  await user.click(
    screen.getByRole('button', { name: 'Load earlier messages' })
  )
  expect(screen.getByText('Question-0')).toBeVisible()
  view.rerender(<PlaygroundChat messages={[]} />)
  view.rerender(<PlaygroundChat messages={questions} />)
  expect(screen.queryByText('Question-0')).toBeNull()
  expect(screen.getByText('Question-25')).toBeVisible()
})

it('shows focused message actions and confirms replacement of subsequent messages only once', async () => {
  const user = userEvent.setup()
  const regenerate = vi.fn()
  render(
    <PlaygroundChat
      messages={questions.slice(0, 2)}
      onRegenerateMessage={regenerate}
    />
  )
  const [first, last] = screen.getAllByRole('button', { name: 'Regenerate' })
  first.focus()
  expect(first).toHaveFocus()
  expect(first.closest('.transition-opacity')).toHaveClass(
    'focus-within:opacity-100'
  )
  await user.keyboard('{Enter}')
  const dialog = await screen.findByRole('alertdialog')
  expect(regenerate).not.toHaveBeenCalled()
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(regenerate).not.toHaveBeenCalled()
  await user.click(first)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await waitFor(() => expect(regenerate).toHaveBeenCalledOnce())
  expect(regenerate).toHaveBeenCalledWith(questions[0])
  await user.click(last)
  expect(regenerate).toHaveBeenLastCalledWith(questions[1])
})

it('keeps starter prompts scrollable from the top without following the bottom of a chat log', async () => {
  renderPlayground()
  const prompt = await screen.findByRole('button', { name: 'Analyze data' })
  const starters = screen.getByRole('region', {
    name: 'Start a playground chat',
  })
  expect(starters).toContainElement(prompt)
  expect(starters).toHaveClass(
    'min-h-0',
    'overflow-y-auto',
    'overscroll-contain'
  )
  expect(screen.queryByRole('log')).not.toBeInTheDocument()
  const panel = starters.closest('.rounded-business')
  expect(panel).toHaveClass('min-h-0', 'flex-1', 'overflow-hidden')
  expect(panel).toContainElement(screen.getByPlaceholderText('Ask anything'))
  const title = screen.getByRole('heading', { name: 'Playground' })
  expect(panel).not.toContainElement(title)
  expect(title.closest('[data-slot=page-header]')).toHaveClass(
    'bg-card',
    'rounded-panel'
  )
  expect(prompt).toHaveClass('bg-muted', 'rounded-tile')
  expect(title.closest('[data-slot=page-header]')?.parentElement).toHaveClass(
    'h-(--console-page-height)',
    'min-h-88',
    'flex-none'
  )
  expect(screen.getByPlaceholderText('Ask anything')).toHaveClass(
    'min-h-16',
    'md:min-h-20',
    '[@media(max-height:32rem)]:min-h-10'
  )
})

it('keeps the composer outside the scrollable history and caps its expansion in short windows', async () => {
  useAuthStore.getState().auth.setUser({ id: 1, username: 'reader', role: 1 })
  saveMessages([
    {
      key: 'question',
      from: 'user',
      versions: [{ id: 'first', content: 'Previous question' }],
    },
  ])
  renderPlayground()
  const message = await screen.findByText('Previous question')
  const log = screen.getByRole('log')
  const frame = screen
    .getByRole('heading', { name: 'Playground' })
    .closest('[data-slot=page-header]')?.parentElement
  expect(frame).toHaveClass(
    'h-(--console-page-height)',
    'min-h-88',
    'flex-none'
  )
  expect(frame).toContainElement(log)
  expect(log).toContainElement(message)
  expect(log).toHaveClass('min-h-0', 'flex-1', 'overflow-hidden')
  expect(
    screen.queryByRole('region', { name: 'Start a playground chat' })
  ).not.toBeInTheDocument()
  const input = screen.getByPlaceholderText('Ask anything')
  expect(log).not.toContainElement(input)
  expect(input).toHaveClass(
    'overflow-y-auto',
    '[@media(max-height:32rem)]:max-h-14'
  )
  const form = input.closest('form')
  assert.isNotNull(form)
  const bounds = new DOMRect(0, window.innerHeight - 40, 520, 88)
  vi.spyOn(form, 'getBoundingClientRect').mockReturnValue(bounds)
  const reveal = vi.spyOn(form, 'scrollIntoView')
  const user = userEvent.setup()
  await user.type(input, 'Draft reply')
  expect(reveal).toHaveBeenCalledWith({ block: 'nearest' })
  expect(input).toHaveFocus()
  expect(input).toHaveValue('Draft reply')
})

it('shows the chat preset title above a contained web client without changing its URL', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: 0 },
    },
  })
  client.setQueryData(['status'], {
    chats: [{ Studio: 'https://chat.example.org' }],
  })
  const root = createRootRoute()
  const authenticated = createRoute({
    getParentRoute: () => root,
    id: '_authenticated',
  })
  const chat = createRoute({
    getParentRoute: () => authenticated,
    path: 'chat/$chatId',
    component: ChatRoute.options.component,
  })
  const router = createRouter({
    routeTree: root.addChildren([authenticated.addChildren([chat])]),
    history: createMemoryHistory({ initialEntries: ['/chat/0'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  const frame = await screen.findByTitle('Chat preset: Studio')
  expect(frame).toHaveAttribute('src', 'https://chat.example.org')
  expect(frame).toHaveClass('min-h-0', 'flex-1', 'rounded-business')
  const title = screen.getByRole('heading', { name: 'Studio' })
  expect(title.closest('main')).toHaveClass(
    'h-(--console-page-height)',
    'overflow-hidden',
    'gap-3',
    'md:gap-4'
  )
})
