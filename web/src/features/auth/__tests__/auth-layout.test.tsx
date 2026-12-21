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
import { afterEach, expect, it } from 'vitest'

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
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterContextProvider router={router}>
        <AuthLayout>{null}</AuthLayout>
      </RouterContextProvider>
    </QueryClientProvider>
  )
  return within(screen.getByRole('banner')).getByRole('link')
}

it('keeps the default auth header logo at 28px from loading to ready', () => {
  useSystemConfigStore.getState().setLoading(true)
  const home = renderAuthHeader()
  expect(home).toHaveAccessibleName('Home')
  expect.soft(home.querySelector('[data-slot=skeleton]')).toHaveClass('size-7')

  act(() => useSystemConfigStore.getState().setLoading(false))
  expect(within(home).getByAltText('')).toHaveClass('size-7', 'object-contain')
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
