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
import { render, screen, within } from '@testing-library/react'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, expect, it, vi } from 'vitest'

import zh from '@/i18n/locales/zh.json'
import { api } from '@/lib/api'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { Footer } from '../components/footer'

afterEach(() => {
  vi.restoreAllMocks()
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState())
  useSystemConfigStore.persist.clearStorage()
  localStorage.removeItem('status')
})

async function renderFooter(systemName: string, footer: string) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      success: true,
      data: {
        system_name: systemName,
        footer_html: footer,
        user_agreement_enabled: true,
        privacy_policy_enabled: true,
      },
    },
  })
  const i18n = createInstance()
  await i18n.init({ lng: 'zh', resources: { zh } })
  const queryClient = new QueryClient()
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({ component: Footer }),
  })
  await router.load()
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <RouterProvider router={router} />
      </I18nextProvider>
    </QueryClientProvider>
  )
  const content = within(screen.getByRole('contentinfo'))
  await content.findByRole('link', { name: '用户协议' })
  return content
}

it('combines the configured year and system name with one original project attribution', async () => {
  const footer = await renderFooter('OmniRouter', '2024')

  const link = footer.getByRole('link', { name: 'New API' })
  expect(screen.getByRole('contentinfo').firstElementChild).toHaveClass(
    'bg-card',
    'rounded-panel'
  )
  expect(link).toHaveAttribute('href', 'https://github.com/QuantumNous/new-api')
  expect(link.parentElement).toHaveTextContent(
    /^© 2024 OmniRouter & New API 版权所有，由项目贡献者设计与开发。$/
  )
  expect(footer.getByRole('link', { name: '用户协议' })).toHaveAttribute(
    'href',
    '/legal?document=agreement'
  )
  expect(footer.getByRole('link', { name: '隐私政策' })).toHaveAttribute(
    'href',
    '/legal?document=privacy'
  )
})

it.each(['', '<b>@ 2026 OmniRouter</b>'])(
  'uses the current year for an empty or legacy footer value (%j) and avoids repeating the default name',
  async (savedFooter) => {
    vi.spyOn(Date.prototype, 'getFullYear').mockReturnValue(2031)
    const footer = await renderFooter('New API', savedFooter)

    expect(
      footer.getByRole('link', { name: 'New API' }).parentElement
    ).toHaveTextContent(/^© 2031 New API 版权所有，由项目贡献者设计与开发。$/)
    expect(footer.queryByText('@ 2026 OmniRouter')).not.toBeInTheDocument()
  }
)
