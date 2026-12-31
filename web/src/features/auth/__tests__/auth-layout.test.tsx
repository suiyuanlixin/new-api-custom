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
} from '@tanstack/react-router'
import { act, render, screen, within } from '@testing-library/react'
import { afterEach, assert, expect, it } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { AuthLayout } from '../auth-layout'

afterEach(() => {
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  localStorage.clear()
})

function renderAuthHeader(): HTMLElement {
  const router = createRouter({
    routeTree: createRootRoute(),
    history: createMemoryHistory({ initialEntries: ['/sign-in'] }),
  })
  const client = new QueryClient()
  client.setQueryData(['status'], { system_name: 'New API' })
  client.setQueryData(['notice'], { success: true, data: '' })
  render(
    <QueryClientProvider client={client}>
      <RouterContextProvider router={router}>
        <ThemeProvider defaultTheme='light'>
          <AuthLayout>{null}</AuthLayout>
        </ThemeProvider>
      </RouterContextProvider>
    </QueryClientProvider>
  )
  const banner = screen.getByRole('banner')
  expect(within(banner).getByRole('navigation')).toHaveClass(
    'h-14',
    'md:h-16',
    'rounded-shell'
  )
  expect(within(banner).queryByRole('link', { name: 'Sign in' })).toBeNull()
  const brand = banner.querySelector<HTMLElement>('.site-brand')
  assert.isNotNull(brand)
  return brand
}

it('keeps the default auth header logo at 28px from loading to ready', () => {
  useSystemConfigStore.getState().setLoading(true)
  const home = renderAuthHeader()
  expect(home).toHaveAccessibleName('Home')
  expect(home.querySelector('[data-slot=skeleton]')).toHaveClass('size-7')

  act(() => useSystemConfigStore.getState().setLoading(false))
  expect(home).toHaveClass('site-brand')
  expect(home).not.toHaveClass('hover:underline')
  expect(home.querySelector('[data-site-mark]')).toHaveClass('size-7')
})

it('sizes wide custom logos independently of the auth header font size', () => {
  const logo = '/custom-logo.svg'
  const config = useSystemConfigStore.getState()
  config.setConfig({ logo })
  config.setLoadedLogoUrl(logo)
  config.setLoading(false)

  const image = within(renderAuthHeader()).getByAltText('')
  expect(image).toHaveAttribute('src', logo)
  expect(image).toHaveClass(
    'h-masthead-icon',
    'w-auto',
    'max-w-[5rem]',
    'object-contain'
  )
})
