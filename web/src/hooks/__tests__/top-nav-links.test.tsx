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
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { createInstance } from 'i18next'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useTopNavLinks } from '../use-top-nav-links'

const clients: QueryClient[] = []

async function createWrapper(status: Record<string, unknown>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], status)
  clients.push(client)

  const i18n = createInstance()
  await i18n.init({
    lng: 'en',
    resources: {
      en: {
        translation: { Docs: 'Docs' },
      },
    },
  })

  return function TestWrapper(props: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <I18nextProvider i18n={i18n}>{props.children}</I18nextProvider>
      </QueryClientProvider>
    )
  }
}

afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  vi.restoreAllMocks()
})

describe('top navigation documentation links', () => {
  it('opens the local documentation center when an external docs link is configured', async () => {
    const { result } = renderHook(() => useTopNavLinks(), {
      wrapper: await createWrapper({
        HeaderNavModules: { docs: true },
        docs_link: 'https://docs.example.com',
      }),
    })

    await waitFor(() => {
      expect(result.current).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            title: 'Docs',
            href: '/docs',
          }),
        ])
      )
    })
  })

  it('uses a single Docs entry when no external docs URL is configured', async () => {
    const { result } = renderHook(() => useTopNavLinks(), {
      wrapper: await createWrapper({ HeaderNavModules: { docs: true } }),
    })

    await waitFor(() =>
      expect(result.current).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ title: 'Docs', href: '/docs' }),
        ])
      )
    )
    expect(result.current.filter((link) => link.href === '/docs')).toHaveLength(
      1
    )
  })

  it('hides the documentation entry when the module is disabled', async () => {
    const { result } = renderHook(() => useTopNavLinks(), {
      wrapper: await createWrapper({ HeaderNavModules: { docs: false } }),
    })
    expect(result.current.some((link) => link.href === '/docs')).toBe(false)
  })
})

it.each([
  [undefined, false, false],
  [{ enabled: false, requireAuth: false }, false, false],
  [{ enabled: true, requireAuth: true }, true, true],
  [{ enabled: true, requireAuth: false }, true, false],
])(
  'respects the channel status access configuration %j',
  async (channelStatus, enabled, requiresAuth) => {
    const { result } = renderHook(() => useTopNavLinks(), {
      wrapper: await createWrapper({ HeaderNavModules: { channelStatus } }),
    })
    const link = result.current.find(({ href }) => href === '/channel-status')
    if (enabled) expect(link?.requiresAuth).toBe(requiresAuth)
    else expect(link).toBeUndefined()
  }
)
