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
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import z from 'zod'

import { editorSearch, useEditorPage, useSearchPage } from '../use-editor-page'

afterEach(cleanup)

function List() {
  const { editor, openEditor, closeEditor } = useEditorPage()
  const { openPage, closePage } = useSearchPage('panel', 'record')
  return (
    <>
      <output>{editor ?? 'list'}</output>
      <button type='button' onClick={() => openEditor('new')}>
        Create
      </button>
      <button type='button' onClick={() => openEditor(9)}>
        Edit
      </button>
      <button type='button' onClick={() => closeEditor()}>
        Back
      </button>
      <button
        type='button'
        onClick={() => openPage({ panel: 'model', record: 'a/b' })}
      >
        Model
      </button>
      <button type='button' onClick={() => closePage()}>
        Close
      </button>
    </>
  )
}

async function showList(url: string) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: List,
      validateSearch: z.object({
        editor: editorSearch,
        page: z.number().optional(),
        panel: z.string().optional(),
        record: z.string().optional(),
      }),
    }),
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  return router
}

it('pushes a single editor history entry and preserves filters through browser back and forward', async () => {
  const router = await showList('/?page=3')
  const user = userEvent.setup()
  await user.click(await screen.findByText('Create'))
  expect(await screen.findByText('new')).toBeVisible()
  await user.click(screen.getByText('Edit'))
  expect(await screen.findByText('9')).toBeVisible()
  expect(router.state.location.search).toMatchObject({ page: 3, editor: 9 })
  await user.click(screen.getByText('Back'))
  expect(await screen.findByText('list')).toBeVisible()
  expect(router.state.location.href).toBe('/?page=3')
  await act(async () => router.history.forward())
  expect(await screen.findByText('9')).toBeVisible()
  await act(async () => router.history.back())
  expect(await screen.findByText('list')).toBeVisible()
})

it('closes a direct edit link in place and removes only its own search fields', async () => {
  const router = await showList('/?editor=7&page=2')
  const user = userEvent.setup()
  expect(await screen.findByText('7')).toBeVisible()
  await user.click(screen.getByText('Back'))
  expect(await screen.findByText('list')).toBeVisible()
  expect(router.history.canGoBack()).toBe(false)
  expect(router.state.location.href).toBe('/?page=2')
  await user.click(screen.getByText('Model'))
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({
      panel: 'model',
      record: 'a/b',
    })
  )
  await user.click(screen.getByText('Close'))
  await waitFor(() => expect(router.state.location.href).toBe('/?page=2'))
})

it('rejects invalid editor links without opening a create page', async () => {
  await showList('/?editor=-8')
  expect(await screen.findByText('list')).toBeVisible()
})
