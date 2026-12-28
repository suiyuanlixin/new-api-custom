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
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SettingsPageProvider } from '@/features/system-settings/components/settings-page-context'
import {
  parseSidebarModulesAdmin,
  serializeSidebarModulesAdmin,
} from '@/features/system-settings/maintenance/config'
import { SidebarModulesSection } from '@/features/system-settings/maintenance/sidebar-modules-section'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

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
  useAuthStore.getState().auth.reset()
})

describe('channel status header navigation', () => {
  it('places the sign-in protected link between Model Square and Rankings for visitors', async () => {
    const { result } = renderHook(() => useTopNavLinks(), {
      wrapper: await createWrapper({}),
    })
    const links = result.current
    const index = links.findIndex((link) => link.href === '/pricing')
    expect(links[index + 1]).toEqual({
      title: 'Channel status',
      href: '/channel-status',
      requiresAuth: true,
    })
    expect(links[index + 2].href).toBe('/rankings')
  })

  it.each([
    [{ console: { enabled: true, channel_status: false } }, undefined],
    [{ console: { enabled: false } }, { console: { channel_status: true } }],
    [undefined, { console: { enabled: true, channel_status: false } }],
    [undefined, { console: { enabled: false } }],
  ])(
    'honors the saved admin and personal visibility rules (%j, %j)',
    async (admin, user) => {
      useAuthStore.getState().auth.setUser({
        id: 1,
        username: 'alice',
        role: 1,
        permissions: { sidebar_settings: true },
        sidebar_modules: JSON.stringify(user),
      })
      const { result } = renderHook(() => useTopNavLinks(), {
        wrapper: await createWrapper({
          SidebarModulesAdmin: JSON.stringify(admin),
        }),
      })
      expect(
        result.current.some((link) => link.href === '/channel-status')
      ).toBe(false)
    }
  )

  it('identifies the destination of the existing setting and applies saved changes to the header', async () => {
    const user = userEvent.setup()
    const put = vi
      .spyOn(api, 'put')
      .mockResolvedValue({ data: { success: true } })
    const config = parseSidebarModulesAdmin('{"console":{"detail":true}}')
    const actions = document.createElement('div')
    document.body.appendChild(actions)
    try {
      render(
        <SettingsPageProvider actionsContainer={actions}>
          <SidebarModulesSection
            config={config}
            initialSerialized={serializeSidebarModulesAdmin(config)}
          />
        </SettingsPageProvider>,
        { wrapper: await createWrapper({}) }
      )
      const toggle = screen.getByRole('switch', { name: /Channel status/ })
      expect(toggle).toHaveAccessibleDescription(/Header navigation/)
      const description = screen.getByText(/Header navigation/)
      expect(description.parentElement).toHaveClass('min-w-0')
      expect(description).not.toHaveClass('truncate', 'whitespace-nowrap')
      expect(toggle).toBeChecked()
      await user.click(toggle)
      await user.click(
        screen.getByRole('button', { name: 'Save sidebar modules' })
      )
      await waitFor(() =>
        expect(put).toHaveBeenCalledWith('/api/option/', {
          key: 'SidebarModulesAdmin',
          value: expect.any(String),
        })
      )
      const saved = put.mock.calls[0][1] as { value: string }
      const { result } = renderHook(() => useTopNavLinks(), {
        wrapper: await createWrapper({ SidebarModulesAdmin: saved.value }),
      })
      expect(
        result.current.some((link) => link.href === '/channel-status')
      ).toBe(false)
      expect(result.current.some((link) => link.href === '/dashboard')).toBe(
        true
      )
    } finally {
      actions.remove()
    }
  })

  it('keeps the independent saved status toggle available to accounts that cannot customize navigation', async () => {
    const config = parseSidebarModulesAdmin(
      '{"console":{"enabled":true,"detail":false},"admin":{"enabled":true,"channel":false}}'
    )
    expect(config.console.channel_status).toBe(true)
    useAuthStore.getState().auth.setUser({
      id: 1,
      username: 'alice',
      role: 1,
      permissions: { sidebar_settings: false },
      sidebar_modules: '{"console":{"channel_status":false}}',
    })
    const { result } = renderHook(() => useTopNavLinks(), {
      wrapper: await createWrapper({
        SidebarModulesAdmin: serializeSidebarModulesAdmin(config),
      }),
    })
    expect(
      result.current.filter((link) => link.href === '/channel-status')
    ).toEqual([
      { title: 'Channel status', href: '/channel-status', requiresAuth: false },
    ])
  })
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
