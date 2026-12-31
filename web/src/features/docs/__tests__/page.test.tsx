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
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import en from '@/i18n/locales/en.json'
import fr from '@/i18n/locales/fr.json'
import ja from '@/i18n/locales/ja.json'
import ru from '@/i18n/locales/ru.json'
import viLocale from '@/i18n/locales/vi.json'
import zhTW from '@/i18n/locales/zh-TW.json'
import zhCN from '@/i18n/locales/zh.json'
import { Route as DocumentationRoute } from '@/routes/docs'
import { useAuthStore } from '@/stores/auth-store'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { DocsContent } from '..'
import { docsSearchSchema } from '../lib/search'

const queryClients: QueryClient[] = []
const localeResources = { en, fr, ja, ru, vi: viLocale, zhCN, zhTW }

function mockCompactViewport(width: number) {
  const listeners = new Set<() => void>()
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches:
      query.includes('prefers-reduced-motion') ||
      (query.includes('max-width') && width < 1024),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn((_type: string, listener: () => void) => {
      listeners.add(listener)
    }),
    removeEventListener: vi.fn((_type: string, listener: () => void) => {
      listeners.delete(listener)
    }),
    dispatchEvent: vi.fn(),
  }))
  return (nextWidth: number) => {
    width = nextWidth
    act(() => {
      for (const listener of listeners) listener()
    })
  }
}

beforeEach(() => {
  useSystemConfigStore.getState().setConfig({ systemName: 'OmniRouter' })
  window.localStorage.clear()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
  useAuthStore.getState().auth.reset()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  queryClients.splice(0).forEach((client) => client.clear())
  useAuthStore.getState().auth.reset()
  window.localStorage.clear()
})

async function renderPage(initialEntry = '/docs', pending?: Promise<void>) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {
    server_address: 'https://newapi.example.test',
  })
  client.setQueryData(['notice'], { success: true, data: '' })
  queryClients.push(client)

  const i18n = createInstance()
  await i18n.init({
    lng: 'en',
    fallbackLng: 'en',
    resources: localeResources,
    interpolation: { escapeValue: false },
  })

  const rootRoute = createRootRoute()
  const docsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/docs',
    validateSearch: docsSearchSchema,
    pendingComponent: DocumentationRoute.options.pendingComponent,
    pendingMs: DocumentationRoute.options.pendingMs,
    pendingMinMs: DocumentationRoute.options.pendingMinMs,
    loader: pending ? () => pending : undefined,
    component: DocsContent,
  })
  const keysRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/keys',
    component: () => null,
  })
  const signInRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/sign-in',
    component: () => null,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([docsRoute, keysRoute, signInRoute]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
  const loaded = router.load()
  if (!pending) await loaded

  const view = render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </I18nextProvider>
    </QueryClientProvider>
  )

  return { ...view, i18n, router, loaded }
}

describe('documentation center', () => {
  it('uses the configured name throughout documentation and reacts to changes with a spaced Chinese title', async () => {
    const { i18n, router } = await renderPage('/docs?page=chatgpt')
    await act(async () => {
      useSystemConfigStore.getState().setConfig({ systemName: 'Aurora Hub' })
    })
    expect(
      screen.getByRole('heading', { name: 'Add Aurora Hub in CC Switch' })
    ).toBeVisible()
    expect(screen.getByText('Aurora Hub', { exact: true })).toBeVisible()
    expect(document.body).not.toHaveTextContent('OmniRouter')
    await act(async () => {
      useSystemConfigStore
        .getState()
        .setConfig({ systemName: '  OmniRouter  ' })
      await i18n.changeLanguage('zhCN')
      await router.navigate({ to: '/docs', search: { page: 'features' } })
    })
    expect(
      screen.getByRole('heading', { level: 1, name: 'OmniRouter 功能指南' })
    ).toBeVisible()
    await act(async () => {
      useSystemConfigStore.getState().setConfig({ systemName: '' })
    })
    expect(
      screen.getByRole('heading', { level: 1, name: 'New API 功能指南' })
    ).toBeVisible()
  })

  it('keeps the sidebar title and navigation evenly spaced while the documentation route loads', async () => {
    let finishLoading!: () => void
    const pending = new Promise<void>((resolve) => {
      finishLoading = resolve
    })
    const { loaded } = await renderPage('/docs', pending)
    const skeleton = await screen.findByRole('status', { name: 'Loading...' })
    expect(skeleton).toHaveAttribute('aria-busy', 'true')
    expect(skeleton).toHaveClass(
      'gap-3',
      'md:gap-4',
      'lg:grid-cols-[15rem_minmax(0,1fr)]',
      'xl:grid-cols-[15rem_minmax(0,1fr)_13rem]'
    )
    expect(
      skeleton.querySelector('aside [data-slot=card]')?.parentElement
    ).toHaveClass('flex', 'flex-col', 'gap-4')
    for (const body of skeleton.querySelectorAll(
      'aside [data-slot=card-content]'
    )) {
      expect(body).toHaveClass('px-3')
      expect(body.closest('[data-slot=card]')).toHaveClass('py-3')
    }
    await act(async () => {
      finishLoading()
      await loaded
    })
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'OmniRouter feature guide',
      })
    ).toBeVisible()
    expect(
      screen.queryByRole('status', { name: 'Loading...' })
    ).not.toBeInTheDocument()
    expect(
      screen
        .getByRole('complementary', { name: 'Docs' })
        .querySelector('[data-slot=card]')?.parentElement
    ).toHaveClass('flex', 'flex-col', 'gap-4')
  })

  it('opens the feature guide by default and reuses the configured legal pages', async () => {
    await renderPage()

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'OmniRouter feature guide',
      })
    ).toBeVisible()
    const article = screen.getByRole('article')
    expect(article).toHaveClass('rounded-business', 'bg-card', 'p-4', 'md:p-6')
    expect(article.querySelector('header')).not.toHaveClass('border-b')
    const nav = screen.getByRole('navigation', {
      name: 'Documentation navigation',
    })
    expect(
      within(nav).getByRole('link', { name: 'OmniRouter feature guide' })
    ).toHaveAttribute('aria-current', 'page')
    expect(
      within(nav).getByRole('link', { name: 'User Agreement' })
    ).toHaveAttribute('href', '/legal?document=agreement')
    expect(
      within(nav).getByRole('link', { name: 'Privacy Policy' })
    ).toHaveAttribute('href', '/legal?document=privacy')
  })

  it('navigates to the CC Switch tutorial and restores the previous article on back', async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    const nav = await screen.findByRole('navigation', {
      name: 'Documentation navigation',
    })
    await user.click(within(nav).getByRole('link', { name: 'ChatGPT setup' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'ChatGPT setup' })
    ).toBeVisible()
    expect(screen.getByText('https://newapi.example.test/v1')).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Add OmniRouter in CC Switch' })
    ).toBeVisible()
    await act(async () => router.history.back())
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'OmniRouter feature guide',
      })
    ).toBeVisible()
  })

  it('opens a deep link to Claude Code with the Anthropic server address', async () => {
    await renderPage('/docs?page=claude-code')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Claude Code setup',
      })
    ).toBeVisible()
    expect(screen.getByText('https://newapi.example.test')).toBeVisible()
  })

  it.each([390, 720, 900])(
    'keeps mobile search and directory icons in one row and navigates through a dialog at %ipx',
    async (width) => {
      mockCompactViewport(width)
      const user = userEvent.setup()
      await renderPage()
      const search = screen.getByRole('button', {
        name: 'Search documentation',
      })
      const trigger = await screen.findByRole('button', {
        name: 'Browse documentation',
      })
      expect(search).toHaveClass('size-9')
      expect(search).not.toHaveClass('w-full', 'h-11')
      expect(trigger).toHaveClass('size-9', 'rounded-xl')
      expect(trigger.closest('[data-slot=card]')).toHaveClass(
        'rounded-2xl',
        'py-2'
      )
      expect(trigger.closest('[data-slot=card-header]')).toHaveClass('px-2')
      expect(search.parentElement).toContainElement(trigger)
      expect(search.parentElement?.parentElement).toHaveClass(
        'flex-row',
        'justify-between'
      )
      expect(
        screen.queryByRole('navigation', {
          name: 'Mobile documentation navigation',
        })
      ).not.toBeInTheDocument()
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
      trigger.focus()
      await user.keyboard('{Enter}')
      expect(trigger).toHaveAttribute('aria-expanded', 'true')
      const dialog = await screen.findByRole('dialog', {
        name: 'Documentation navigation',
      })
      expect(dialog).toHaveClass(
        'overflow-y-auto',
        'px-3',
        'sm:px-3',
        'pb-2',
        'sm:pb-2'
      )
      fireEvent.scroll(dialog, { target: { scrollTop: 180 } })
      expect(dialog).toBeVisible()
      const nav = screen.getByRole('navigation', {
        name: 'Mobile documentation navigation',
      })
      expect(dialog).toContainElement(nav)
      expect(
        within(nav).getByRole('link', { name: 'OmniRouter feature guide' })
      ).toHaveAttribute('aria-current', 'page')
      await user.click(within(nav).getByRole('link', { name: 'Agent setup' }))
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Agent setup' })
      ).toBeVisible()
      await waitFor(() => expect(dialog).not.toBeInTheDocument())
      expect(trigger).toHaveAttribute('aria-expanded', 'false')
      expect(trigger).toHaveFocus()
      await user.click(trigger)
      const reopened = await screen.findByRole('dialog', {
        name: 'Documentation navigation',
      })
      expect(
        within(reopened).getByRole('link', { name: 'Agent setup' })
      ).toHaveAttribute('aria-current', 'page')
      await user.keyboard('{Escape}')
      await waitFor(() => expect(reopened).not.toBeInTheDocument())
      expect(trigger).toHaveFocus()
      await user.click(search)
      const searchDialog = await screen.findByRole('dialog', {
        name: 'Search documentation',
      })
      await user.keyboard('{Escape}')
      await waitFor(() => expect(searchDialog).not.toBeInTheDocument())
      expect(search).toHaveFocus()
    }
  )

  it('switches from the mobile directory to one search dialog using the shortcut', async () => {
    mockCompactViewport(390)
    await renderPage()
    const user = userEvent.setup()
    const search = screen.getByRole('button', { name: 'Search documentation' })
    await user.click(
      screen.getByRole('button', { name: 'Browse documentation' })
    )
    await screen.findByRole('dialog', { name: 'Documentation navigation' })
    await user.keyboard('{Control>}k{/Control}')
    const dialog = await screen.findByRole('dialog', {
      name: 'Search documentation',
    })
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Documentation navigation' })
      ).not.toBeInTheDocument()
    )
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.type(within(dialog).getByRole('combobox'), '529')
    await user.click(await within(dialog).findByRole('option', { name: /529/ }))
    expect(
      await screen.findByRole('table', { name: 'Error explanations' })
    ).toBeVisible()
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(search).toHaveFocus()
  })

  it('restores desktop navigation on resize and does not reopen the mobile directory', async () => {
    const resize = mockCompactViewport(390)
    await renderPage()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole('button', { name: 'Browse documentation' })
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Documentation navigation',
    })
    resize(1280)
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    expect(
      screen.getByRole('navigation', { name: 'Documentation navigation' })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Search documentation' })
    ).toHaveClass('h-11', 'w-full')
    expect(
      screen.queryByRole('button', { name: 'Browse documentation' })
    ).not.toBeInTheDocument()
    resize(390)
    expect(
      screen.getByRole('button', { name: 'Browse documentation' })
    ).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('falls back to the feature guide for an unknown article', async () => {
    await renderPage('/docs?page=unknown')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'OmniRouter feature guide',
      })
    ).toBeVisible()
  })

  it('shows the management access token example and actual endpoint permissions', async () => {
    const user = userEvent.setup()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText')
    await renderPage('/docs?page=management-api')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Management API documentation',
      })
    ).toBeVisible()
    expect(screen.getByText('https://newapi.example.test/api')).toBeVisible()
    expect(screen.getByText('/api/log/self')).toBeVisible()
    expect(screen.getAllByText('api_key:write')).toHaveLength(3)
    expect(
      await screen.findByText(/curl.*OMNIROUTER_ACCESS_TOKEN/)
    ).toBeVisible()
    const code = await screen.findByRole('group', { name: 'Bash' })
    expect(code).toHaveClass('bg-muted', 'rounded-tile')
    expect(code).not.toHaveClass('border')
    const toolbar = within(code).getByText('Bash').closest('.bg-secondary')
    expect(toolbar).toContainElement(
      within(code).getByRole('button', { name: 'Copy to clipboard' })
    )
    await user.click(
      within(code).getByRole('button', { name: 'Copy to clipboard' })
    )
    expect(writeText).toHaveBeenCalledWith(
      [
        "curl 'https://newapi.example.test/api/user/self' \\",
        '  --header "Authorization: Bearer $OMNIROUTER_ACCESS_TOKEN"',
      ].join('\n')
    )
    expect(within(code).getByRole('button', { name: 'Copied' })).toBeVisible()
  })

  it('opens a troubleshooting answer when its question is selected', async () => {
    const user = userEvent.setup()
    const { i18n } = await renderPage('/docs?page=faq')
    const question = await screen.findByRole('button', {
      name: 'Why did switching providers in CC Switch have no effect?',
    })
    expect(question).toHaveAttribute('aria-expanded', 'false')
    await user.click(question)
    expect(question).toHaveAttribute('aria-expanded', 'true')
    expect(
      screen.getByText(/Confirm that you clicked Enable for the correct client/)
    ).toBeVisible()
    await act(async () => {
      await i18n.changeLanguage('fr')
    })
    expect(
      screen.getByRole('button', {
        name: fr.translation[
          'Why did switching providers in CC Switch have no effect?'
        ],
      })
    ).toHaveAttribute('aria-expanded', 'true')
  })

  it('shows switching and rate-limit questions in the FAQ', async () => {
    await renderPage('/docs?page=faq')
    expect(
      await screen.findByRole('button', {
        name: 'Why did switching providers in CC Switch have no effect?',
      })
    ).toBeVisible()
    expect(
      screen.getByRole('button', {
        name: 'What should I do when requests are rate limited?',
      })
    ).toBeVisible()
  })

  it('explains common and provider-specific API status codes in a table', async () => {
    await renderPage('/docs?page=errors')
    const table = await screen.findByRole('table', {
      name: 'Error explanations',
    })
    expect(
      within(table).getByRole('columnheader', { name: 'Status code' })
    ).toBeVisible()
    expect(
      within(table).getByRole('columnheader', { name: 'Recommended action' })
    ).toBeVisible()
    expect(within(table).getByText('401')).toBeVisible()
    expect(within(table).getByText('429')).toBeVisible()
    expect(within(table).getByText('529')).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: 'Why did switching providers in CC Switch have no effect?',
      })
    ).not.toBeInTheDocument()
  })

  it('finds a status code through documentation search', async () => {
    const user = userEvent.setup()
    const { router } = await renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Search documentation' })
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Search documentation',
    })
    await user.type(within(dialog).getByRole('combobox'), '529')
    await user.click(await within(dialog).findByRole('option', { name: /529/ }))
    expect(
      await screen.findByRole('table', { name: 'Error explanations' })
    ).toBeVisible()
    expect(router.state.location.hash).toBe('error-529')
  })

  it('separates general questions from error explanations', async () => {
    await renderPage('/docs?page=faq')
    expect(
      await screen.findByRole('button', {
        name: 'Do I need a ChatGPT or Claude subscription?',
      })
    ).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: 'Why do I get 404 or an unsupported endpoint?',
      })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Error explanations' })
    ).toHaveAttribute('href', '/docs?page=errors')
  })

  it('keeps legal links in the sidebar without a duplicate FAQ answer', async () => {
    await renderPage('/docs?page=faq')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Frequently asked questions',
      })
    ).toBeVisible()
    expect(
      screen.queryByRole('button', {
        name: 'Where can I find the service terms and privacy information?',
      })
    ).not.toBeInTheDocument()
    const nav = screen.getByRole('navigation', {
      name: 'Documentation navigation',
    })
    expect(
      within(nav).getByRole('link', { name: 'User Agreement' })
    ).toHaveAttribute('href', '/legal?document=agreement')
    expect(
      within(nav).getByRole('link', { name: 'Privacy Policy' })
    ).toHaveAttribute('href', '/legal?document=privacy')
  })

  it('places documentation search inside the directory sidebar', async () => {
    await renderPage()
    const sidebar = await screen.findByRole('complementary', { name: 'Docs' })
    expect(
      within(sidebar)
        .getByRole('button', { name: 'Search documentation' })
        .closest('[data-slot=card-header]')
    ).toHaveClass('px-3')
    const directory = within(sidebar).getByRole('navigation', {
      name: 'Documentation navigation',
    })
    expect(within(directory).getAllByRole('heading')[0]).toHaveClass('px-3')
    expect(directory.closest('[data-slot=card]')).toHaveClass(
      'rounded-panel',
      'py-3'
    )
    expect(directory.closest('[data-slot=card-content]')).toHaveClass('px-3')
    for (const link of within(directory).getAllByRole('link')) {
      expect(link).toHaveClass('px-3', 'lg:rounded-tile')
    }
    expect(
      within(sidebar).getByRole('button', { name: 'Search documentation' })
    ).toBeVisible()
    expect(
      within(screen.getByRole('article')).queryByRole('button', {
        name: 'Search documentation',
      })
    ).not.toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Search documentation' })
    ).toHaveLength(1)
  })

  it('aligns search input edges and results with the title using roomier dialog insets', async () => {
    await renderPage()
    await userEvent
      .setup()
      .click(
        await screen.findByRole('button', { name: 'Search documentation' })
      )
    const dialog = await screen.findByRole('dialog', {
      name: 'Search documentation',
    })
    expect(dialog).toHaveClass('px-4', 'sm:px-5')
    expect(
      within(dialog)
        .getByRole('heading', { name: 'Search documentation' })
        .closest('[data-slot=dialog-header]')
    ).toHaveClass('px-1')
    const command = dialog.querySelector('[data-slot=command]')
    expect(command).toHaveAttribute('data-layout', 'search-dialog')
    expect(command).toHaveClass(
      'p-0',
      '[&_[data-slot=command-input-wrapper]]:px-2',
      '[&_[data-slot=command-group]]:px-0'
    )
    for (const option of within(dialog).getAllByRole('option')) {
      expect(option).toHaveClass('px-2')
    }
  })

  it('provides section links in the current article index', async () => {
    await renderPage('/docs?page=management-api')
    const toc = await screen.findByRole('navigation', { name: 'On this page' })
    const link = within(toc).getByRole('link', { name: 'Common endpoints' })
    expect(link).toHaveAttribute('href', '/docs?page=management-api#endpoints')
    expect(toc.closest('[data-slot=card]')).toHaveClass('rounded-panel', 'py-3')
    expect(toc.closest('[data-slot=card-content]')).toHaveClass('px-3')
    expect(link).toHaveClass('rounded-tile')
    expect(document.querySelector('#endpoints')).toHaveAccessibleName(
      'Common endpoints'
    )
  })

  it('highlights the first section again after later sections move out of view', async () => {
    await renderPage()
    const nav = within(
      await screen.findByRole('navigation', { name: 'On this page' })
    )
    const first = nav.getByRole('link', { name: 'Your first connection' })
    const second = nav.getByRole('link', { name: 'Explore the console' })
    let offset = 0
    const sections = [...document.querySelectorAll('article section')]
    for (const [index, section] of sections.entries()) {
      vi.spyOn(section, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, [304, 488, 1136][index] - offset, 600, 154)
      )
    }
    offset = 488
    fireEvent.scroll(window)
    await waitFor(() =>
      expect(second).toHaveAttribute('aria-current', 'location')
    )
    offset = 140
    fireEvent.scroll(window)
    await waitFor(() =>
      expect(first).toHaveAttribute('aria-current', 'location')
    )
    expect(second).not.toHaveAttribute('aria-current')
  })

  it('keeps an explicit anchor current when the remaining sections share the same bottom scroll position', async () => {
    await renderPage('/docs?page=features#console')
    const nav = within(
      await screen.findByRole('navigation', { name: 'On this page' })
    )
    const selected = nav.getByRole('link', { name: 'Explore the console' })
    let offset = 0
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(
      window.innerHeight + 608
    )
    vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => offset)
    const sections = [...document.querySelectorAll('article section')]
    for (const [index, section] of sections.entries()) {
      vi.spyOn(section, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, [304, 872, 1136][index] - offset, 600, 154)
      )
    }
    fireEvent.scroll(window)
    await waitFor(() => expect(selected).not.toHaveAttribute('aria-current'))
    offset = 608
    fireEvent.scroll(window)
    await waitFor(() =>
      expect(selected).toHaveAttribute('aria-current', 'location')
    )
  })

  it('updates the section indicator when history moves between anchors on the same article', async () => {
    const { router } = await renderPage('/docs?page=management-api#endpoints')
    const nav = within(
      await screen.findByRole('navigation', { name: 'On this page' })
    )
    const endpoints = nav.getByRole('link', { name: 'Common endpoints' })
    const example = nav.getByRole('link', {
      name: 'Example: read your profile',
    })
    expect(endpoints).toHaveAttribute('aria-current', 'location')
    await act(async () => {
      await router.navigate({
        to: '/docs',
        search: { page: 'management-api' },
        hash: 'example',
      })
    })
    expect(example).toHaveAttribute('aria-current', 'location')
    expect(endpoints).not.toHaveAttribute('aria-current')
    await act(async () => router.history.back())
    await waitFor(() =>
      expect(endpoints).toHaveAttribute('aria-current', 'location')
    )
  })

  it('searches article text and opens the matching section with the keyboard', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.keyboard('{Control>}k{/Control}')
    const dialog = await screen.findByRole('dialog', {
      name: 'Search documentation',
    })
    const input = within(dialog).getByRole('combobox')
    await user.type(input, 'OMNIROUTER_ACCESS_TOKEN')
    expect(
      await within(dialog).findByRole('option', {
        name: /Example: read your profile/,
      })
    ).toBeVisible()
    await user.keyboard('{Enter}')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Management API documentation',
      })
    ).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows a no-results state and closes search with Escape', async () => {
    const user = userEvent.setup()
    await renderPage()
    const trigger = await screen.findByRole('button', {
      name: 'Search documentation',
    })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog', {
      name: 'Search documentation',
    })
    await user.type(
      within(dialog).getByRole('combobox'),
      'zz-no-such-document-zz'
    )
    expect(within(dialog).getByText('No results found.')).toBeVisible()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('smoothly scrolls to the question selected from the page index', async () => {
    const user = userEvent.setup()
    const matchMedia = window.matchMedia
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      ...matchMedia(query),
      matches: false,
    }))
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    const { router } = await renderPage('/docs?page=faq')
    const toc = await screen.findByRole('navigation', { name: 'On this page' })
    await user.click(
      within(toc).getByRole('link', {
        name: 'Do I need a ChatGPT or Claude subscription?',
      })
    )
    expect(
      screen.getByRole('button', {
        name: 'Do I need a ChatGPT or Claude subscription?',
      })
    ).toHaveAttribute('aria-expanded', 'true')
    expect(router.state.location.hash).toBe('subscriptions')
    expect(scrollIntoView).toHaveBeenLastCalledWith({
      behavior: 'smooth',
      block: 'start',
    })
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(
      document.querySelector('#subscriptions')
    )
  })

  it('respects reduced motion when scrolling from the page index', async () => {
    const user = userEvent.setup()
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    await renderPage('/docs?page=management-api')
    const toc = await screen.findByRole('navigation', { name: 'On this page' })
    await user.click(
      within(toc).getByRole('link', { name: 'Common endpoints' })
    )
    expect(scrollIntoView).toHaveBeenLastCalledWith({
      behavior: 'auto',
      block: 'start',
    })
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(
      document.querySelector('#endpoints')
    )
  })

  it('searches translated answer text after switching languages', async () => {
    const user = userEvent.setup()
    const { i18n } = await renderPage()
    await user.click(
      await screen.findByRole('button', { name: 'Search documentation' })
    )
    await act(async () => {
      await i18n.changeLanguage('fr')
    })
    const dialog = screen.getByRole('dialog', {
      name: fr.translation['Search documentation'],
    })
    await user.type(within(dialog).getByRole('combobox'), 'interrompre')
    expect(
      await within(dialog).findByRole('option', {
        name: (name) =>
          name.includes(
            fr.translation['Can I connect several applications or devices?']
          ),
      })
    ).toBeVisible()
  })

  it('updates the article and navigation across all seven interface languages', async () => {
    const { i18n } = await renderPage()
    await screen.findByRole('heading', {
      level: 1,
      name: 'OmniRouter feature guide',
    })

    for (const [language, resource] of Object.entries(localeResources)) {
      await act(async () => {
        await i18n.changeLanguage(language)
      })
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: resource.translation['{{systemName}} feature guide'].replaceAll(
            '{{systemName}}',
            'OmniRouter'
          ),
        })
      ).toBeVisible()
      expect(
        screen.getByRole('navigation', {
          name: resource.translation['Documentation navigation'],
        })
      ).toBeVisible()
    }
  })
})
