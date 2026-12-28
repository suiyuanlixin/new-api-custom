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
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, assert, expect, it, vi } from 'vitest'

import { Route as ChatRoute } from '@/routes/_authenticated/chat/$chatId'
import { useAuthStore } from '@/stores/auth-store'

import { Playground } from '..'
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
