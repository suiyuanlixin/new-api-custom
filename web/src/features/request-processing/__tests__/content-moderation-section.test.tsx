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
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import { ContentModerationSection } from '../components/content-moderation-section'

const violation = {
  id: 4,
  user_id: 12,
  username: 'sample-user',
  team_id: 0,
  team_key_id: 0,
  team_member_id: 0,
  group: 'default',
  model: 'gpt-4o-mini',
  categories: ['violence'],
  created_at: 1784000000,
  banned: false,
  violation_count: 1,
  content_retained: true,
}

let client: QueryClient
let get: ReturnType<typeof vi.spyOn>
let retainedContent = true

beforeEach(() => {
  retainedContent = true
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/content_moderation/settings') {
      return {
        data: {
          success: true,
          data: { enabled: true, ban_threshold: 3 },
        },
      }
    }
    if (url === '/api/content_moderation/violations') {
      return {
        data: {
          success: true,
          data: { items: [violation], total: 1, page: 1, page_size: 20 },
        },
      }
    }
    if (url === '/api/group/') {
      return { data: { success: true, data: ['default', 'vip'] } }
    }
    if (url === '/api/content_moderation/violations/4') {
      return {
        data: {
          success: true,
          data: {
            ...violation,
            content: retainedContent ? 'first line\n  matched phrase' : '',
            content_retained: retainedContent,
          },
        },
      }
    }
    throw new Error(`Unexpected GET ${url}`)
  })
})

test('team violations show and filter by the verified member ID', async () => {
  const teamViolation = {
    ...violation,
    user_id: -41,
    username: 'team-member',
    team_id: 5,
    team_key_id: 41,
    team_member_id: 29,
  }
  get.mockImplementation(async (url: string) => {
    if (url === '/api/content_moderation/violations') {
      return {
        data: {
          success: true,
          data: { items: [teamViolation], total: 1, page: 1, page_size: 20 },
        },
      }
    }
    if (url === '/api/content_moderation/violations/4') {
      return {
        data: { success: true, data: { ...teamViolation, content: '' } },
      }
    }
    if (url === '/api/group/') {
      return { data: { success: true, data: ['default'] } }
    }
    return {
      data: {
        success: true,
        data: { enabled: true, ban_threshold: 3 },
      },
    }
  })

  const user = userEvent.setup()
  renderSection()
  const row = await screen.findByRole('row', { name: /team-member/ })
  expect(within(row).getByText(/#29 · Team #5/)).toBeVisible()

  await user.click(within(row).getByRole('button', { name: 'Details' }))
  expect(await screen.findByText('team-member (#29)')).toBeVisible()
  expect(screen.getByText('#5')).toBeVisible()
  await user.keyboard('{Escape}')

  await user.type(screen.getByLabelText('User ID'), '29')
  await user.click(screen.getByRole('button', { name: 'Apply filters' }))
  await waitFor(() =>
    expect(get).toHaveBeenLastCalledWith('/api/content_moderation/violations', {
      params: { page: 1, page_size: 20, user_id: '29' },
    })
  )
})

afterEach(() => {
  cleanup()
  client.clear()
  vi.restoreAllMocks()
})

function renderSection() {
  return render(
    <QueryClientProvider client={client}>
      <ContentModerationSection />
    </QueryClientProvider>
  )
}

test('violation details load only after opening a record and preserve line breaks', async () => {
  const user = userEvent.setup()
  renderSection()

  const row = await screen.findByRole('row', { name: /sample-user/ })
  expect(within(row).getByText(/Violence/)).toBeVisible()
  expect(get).not.toHaveBeenCalledWith('/api/content_moderation/violations/4')

  await user.click(within(row).getByRole('button', { name: 'Details' }))

  const content = await screen.findByText(
    (_text, element) =>
      element?.tagName === 'PRE' &&
      element.textContent === 'first line\n  matched phrase'
  )
  expect(content.tagName).toBe('PRE')
  expect(content).toHaveClass('whitespace-pre-wrap')
  expect(get).toHaveBeenCalledWith('/api/content_moderation/violations/4')
})

test('applying filters requests the selected user and group', async () => {
  const user = userEvent.setup()
  renderSection()
  await screen.findByRole('row', { name: /sample-user/ })

  await user.type(screen.getByLabelText('User ID'), '12')
  await user.click(screen.getByRole('button', { name: 'Apply filters' }))

  await waitFor(() => expect(get).toHaveBeenCalledTimes(4))
  expect(get).toHaveBeenLastCalledWith('/api/content_moderation/violations', {
    params: { page: 1, page_size: 20, user_id: '12' },
  })
})

test('details explain when text evidence is unavailable', async () => {
  retainedContent = false
  const user = userEvent.setup()
  renderSection()
  const row = await screen.findByRole('row', { name: /sample-user/ })

  await user.click(within(row).getByRole('button', { name: 'Details' }))

  const notice = await screen.findByText(
    'No text evidence is available for this violation.'
  )
  expect(notice).toHaveAttribute('role', 'status')
})

test('disabling record retention sends the configured ban threshold', async () => {
  const user = userEvent.setup()
  const put = vi.spyOn(api, 'put').mockResolvedValue({
    data: {
      success: true,
      data: { enabled: false, ban_threshold: 3 },
    },
  })
  renderSection()
  await screen.findByLabelText('Ban after violations')

  await user.click(
    screen.getByRole('switch', { name: 'Enable violation tracking' })
  )
  await user.click(screen.getByRole('button', { name: 'Save Changes' }))

  await waitFor(() => expect(put).toHaveBeenCalledOnce())
  expect(put).toHaveBeenCalledWith(
    '/api/content_moderation/settings',
    { enabled: false, ban_threshold: 3 },
    expect.anything()
  )
})
