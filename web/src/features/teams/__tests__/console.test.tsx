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
  createBrowserHistory,
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, onTestFinished, vi } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'
import { useSidebarView } from '@/hooks/use-sidebar-view'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { useTeamData, type Member, type TeamOverview } from '../api'
import { TeamConsole } from '../console'
import { TeamPricing } from '../pricing'
import { Workspaces, WorkspaceSwitcher } from '../workspaces'

it('loads the member directory after a quick remount cancels the first request', async () => {
  const original = api.defaults.adapter
  const client = new QueryClient()
  useAuthStore.getState().auth.setUser({ id: 2, role: 1, username: 'owner' })
  api.defaults.adapter = async (config) => ({
    config,
    data: { success: true, data: { members: [{ user_id: 7 }] } },
    headers: {},
    status: 200,
    statusText: 'OK',
  })
  try {
    const mount = () =>
      renderHook(() => useTeamData('/9/view/members'), {
        wrapper: ({ children }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      })
    mount().unmount()
    const current = mount()
    await waitFor(() => expect(current.result.current.isPending).toBe(false))
    expect(current.result.current.data).toEqual({ members: [{ user_id: 7 }] })
    current.unmount()
  } finally {
    api.defaults.adapter = original
    client.clear()
    useAuthStore.getState().auth.reset()
  }
})

it('opens team and pricing group lists in the dialog and shows the selected team group', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const status = { team_workspaces_enabled: true }
  client.setQueryData(['status'], status)
  useAuthStore
    .getState()
    .auth.setUser({ id: 2, role: 100, username: 'site-root' })
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    if (url === '/api/status') return { data: { success: true, data: status } }
    if (url !== '/api/teams/pricing') throw new Error('Unexpected request')
    return {
      data: {
        success: true,
        data: {
          teams: [{ id: 7, name: 'Editors', pricing_group: 'staff' }],
          groups: { staff: 1, default: 1 },
        },
      },
    }
  })
  try {
    render(
      <QueryClientProvider client={client}>
        <TeamPricing />
      </QueryClientProvider>
    )
    await user.click(screen.getByRole('button', { name: 'Team pricing' }))
    const team = await screen.findByRole('combobox', { name: 'Team' })
    const save = screen.getByRole('button', { name: 'Save changes' })
    expect(save).toBeDisabled()
    await user.click(team)
    await user.click(
      await screen.findByRole('option', { name: 'Editors (#7)' })
    )
    const group = screen.getByRole('combobox', { name: 'Pricing group' })
    expect(group).toHaveTextContent('staff')
    expect(save).toBeEnabled()
    await user.click(group)
    await user.click(await screen.findByRole('option', { name: 'default' }))
    expect(group).toHaveTextContent('default')
    await user.click(team)
    await user.click(await screen.findByRole('option', { name: 'Select team' }))
    expect(save).toBeDisabled()
  } finally {
    get.mockRestore()
    client.clear()
    useAuthStore.getState().auth.reset()
  }
})

async function consoleFixture(
  section: string,
  role: TeamOverview['role'] = 'owner',
  balance = 0,
  canManageMembers = role === 'owner',
  history = createMemoryHistory({
    initialEntries: [section.startsWith('/') ? section : `/teams/9/${section}`],
  })
) {
  const status = {
    team_workspaces_enabled: true,
    SidebarModulesAdmin: JSON.stringify({
      chat: { playground: false },
      console: { audit: false },
    }),
  }
  const info: TeamOverview = {
    membership_generation: 'my-membership',
    my_available_quota: role === 'owner' ? null : 0,
    team: {
      id: 9,
      name: 'Studio',
      description: 'Team description',
      role,
      owner_id: role === 'owner' ? 2 : 1,
      timezone: 'UTC',
      pricing_group: 'Default',
      balance,
      reserved: 0,
      next_owner_id: 0,
      transfer_until: 0,
      link_expiry: 0,
      daily_limit: null,
      monthly_limit: null,
    },
    role,
    can_manage_members: canManageMembers,
    can_read_all_logs: role === 'owner',
    groups: {},
    auto_groups: [],
    request_count: 7,
    used_quota: 0,
    day_spent: 0,
    month_spent: 0,
    relay_enabled: false,
  }
  const teams = [info.team]
  let resolveMembership!: (info: TeamOverview) => void
  const nextMembership = new Promise<TeamOverview>((resolve) => {
    resolveMembership = resolve
  })
  const uid = 2
  useAuthStore.getState().auth.setUser({
    id: uid,
    role: 100,
    username: 'site-root',
    request_count: 98765,
    quota: 1000000,
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], status)
  const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
    let data: unknown
    switch (url) {
      case '/api/status':
        data = status
        break
      case '/api/teams/10/view/overview':
        data = await nextMembership
        break
      case '/api/teams/9/view/overview':
        data = info
        break
      case '/api/teams':
        data = { teams: [...teams], invites: [] }
        break
      case '/api/verify/methods':
        data = {
          scope: 'team.operation',
          methods: [{ method: 'password', available: true }],
          oauth_providers: [],
          password_encryption_enabled: false,
        }
        break
      case '/api/teams/9/console/keys':
      case '/api/teams/9/console/logs':
        data = { items: [], total: 0, page: 1, page_size: 10 }
        break
      case '/api/teams/9/view/members':
        data = {
          members: [
            {
              user_id: 7,
              username: 'staff-example',
              nickname: '',
              remark: '',
              available_quota: 0,
              revision: 0,
              generation: 'test-membership',
              disabled: false,
              role: 'member',
              admin_restrictions: 0,
            },
          ],
          requests: [],
        }
        break
      case '/api/teams/9/console/chart':
      case '/api/teams/9/models':
        data = []
        break
      case '/api/teams/9/console/stats':
        data = { quota: 0, rpm: 0, tpm: 0 }
        break
      case '/api/teams/9/groups':
        data = { default: { desc: 'Default', ratio: 1 } }
        break
      case '/api/teams/9/auto-groups':
        data = { groups: [], max_count: 5 }
        break
      default:
        throw new Error(`Unexpected: ${url}`)
    }
    return { data: { success: true, data } }
  })
  function Shell() {
    const { navGroups } = useSidebarView()
    return (
      <>
        <nav aria-label='workspace navigation'>
          <WorkspaceSwitcher />
          {navGroups.map((g) => (
            <div key={g.id} aria-label={g.title} role='group'>
              {g.items.map((i) => (
                <span key={i.url ?? i.title}>{i.title}</span>
              ))}
            </div>
          ))}
        </nav>
        <Outlet />
      </>
    )
  }
  const root = createRootRoute()
  const auth = createRoute({
    getParentRoute: () => root,
    id: '_authenticated',
    component: Shell,
  })
  const teamRoute = createRoute({
    getParentRoute: () => auth,
    path: 'teams/$teamId/$section',
    component: () => {
      const { teamId, section: active } = teamRoute.useParams()
      return <TeamConsole id={Number(teamId)} section={active} />
    },
  })
  const chooserRoute = createRoute({
    getParentRoute: () => auth,
    path: 'workspaces',
    component: Workspaces,
  })
  const personalRoute = createRoute({
    getParentRoute: () => auth,
    path: 'dashboard/$section',
    component: () => null,
  })
  const router = createRouter({
    routeTree: root.addChildren([
      auth.addChildren([teamRoute, chooserRoute, personalRoute]),
    ]),
    history,
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <SidebarProvider>
        <RouterProvider router={router} />
      </SidebarProvider>
    </QueryClientProvider>
  )
  return { client, get, info, router, resolveMembership, teams }
}
it('groups team members with team settings without adding site administration links', async () => {
  const { get } = await consoleFixture('overview')
  expect(await screen.findByText('Usage at a glance')).toBeVisible()
  expect(await screen.findByText('7', { exact: true })).toBeInTheDocument()
  const nav = screen.getByRole('navigation', { name: 'workspace navigation' })
  expect(
    within(nav).getByRole('group', { name: 'Workbench' })
  ).toHaveTextContent('API Keys')
  const team = within(nav).getByRole('group', { name: 'Team' })
  expect(team).toHaveTextContent('Wallet')
  expect(team).toHaveTextContent('Team members')
  expect(within(nav).queryByText('System Settings')).toBeNull()
  expect(within(nav).queryByRole('group', { name: 'Admin' })).toBeNull()
  expect(within(nav).queryByText('Playground')).toBeNull()
  expect(within(nav).queryByText('Audit Logs')).toBeNull()
  expect(screen.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await waitFor(() =>
    expect(get.mock.calls.map((c) => c[0])).toContain(
      '/api/teams/9/console/chart'
    )
  )
  expect(
    get.mock.calls
      .map((c) => c[0])
      .every((p) => p === '/api/status' || p.startsWith('/api/teams'))
  ).toBe(true)
})
it.each(['members', 'audit', 'playground'])(
  'denies the %s deep link even when the team member is a site root',
  async (section) => {
    const { get } = await consoleFixture(section, 'member')
    expect(await screen.findByText('Team access denied')).toBeVisible()
    const nav = screen.getByRole('navigation', { name: 'workspace navigation' })
    expect(within(nav).queryByRole('group', { name: 'Admin' })).toBeNull()
    expect(get.mock.calls.some((c) => c[0].endsWith(`/${section}`))).toBe(false)
  }
)
it.each(['admin', 'member'] as const)(
  'keeps the team key page read-only for a team %s, even for site root',
  async (role) => {
    await consoleFixture('keys', role)
    await screen.findByRole('heading', { name: 'API Keys' })
    expect(screen.queryByRole('button', { name: 'Create API Key' })).toBeNull()
  }
)

it('lets only the team owner select members using the original key drawer', async () => {
  await consoleFixture('keys')
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', { name: 'Create API Key' })
  )
  const drawer = within(
    await screen.findByRole('dialog', { name: 'Create API Key' })
  )
  const save = drawer.getByRole('button', { name: 'Create API Key' })
  await waitFor(() => expect(save).toBeEnabled())
  await user.type(drawer.getByRole('textbox', { name: 'Name' }), 'Project')
  await user.click(
    drawer.getByRole('combobox', { name: 'Who can use this key' })
  )
  await user.click(await screen.findByRole('option', { name: 'staff-example' }))
  await user.click(save)
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      '/api/teams/9/keys',
      expect.objectContaining({
        action: 'create',
        name: 'Project',
        allowed_user_ids: [7],
      })
    )
  )
})

it('pauses key creation until the member list can be loaded on retry', async () => {
  const { get } = await consoleFixture('keys')
  const fixtureGet = get.getMockImplementation()
  get.mockImplementation(async (...args) => {
    if (args[0] === '/api/teams/9/view/members') {
      return { data: { success: false } }
    }
    return fixtureGet?.(...args)
  })
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', { name: 'Create API Key' })
  )
  const drawer = within(
    await screen.findByRole('dialog', { name: 'Create API Key' })
  )
  expect(await drawer.findByText('Could not load team members.')).toBeVisible()
  expect(
    drawer.getByRole('combobox', { name: 'Who can use this key' })
  ).toBeDisabled()
  const save = drawer.getByRole('button', { name: 'Create API Key' })
  expect(save).toBeDisabled()

  get.mockImplementation(async (...args) => fixtureGet?.(...args))
  await user.click(drawer.getByRole('button', { name: 'Retry' }))
  await waitFor(() => expect(save).toBeEnabled())
  expect(drawer.queryByRole('alert')).not.toBeInTheDocument()
  expect(
    drawer.getByRole('combobox', { name: 'Who can use this key' })
  ).toHaveAttribute('placeholder', 'Owner only')
})

async function openTeamKeyImportMenu() {
  const { client, get } = await consoleFixture('keys')
  const fixtureGet = get.getMockImplementation()
  get.mockImplementation(async (...args) => {
    if (args[0] === '/api/teams/9/models') {
      return { data: { success: true, data: ['team-model'] } }
    }
    if (args[0] !== '/api/teams/9/console/keys') return fixtureGet?.(...args)
    return {
      data: {
        success: true,
        data: {
          items: [
            {
              id: 51,
              name: 'Studio key',
              masked: 'tm_A**********z999',
              enabled: true,
              can_read: true,
              can_manage: false,
              routing_group: 'studio',
              quota_limit: null,
              used_quota: 0,
              created_at: 1733456789,
              accessed_time: 0,
            },
          ],
          page: 1,
          page_size: 10,
          total: 1,
        },
      },
    }
  })
  const post = vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: { 51: 'sk-demo-studio' } },
  })
  const user = userEvent.setup()
  await screen.findByText('Studio key')
  await user.click(screen.getByRole('button', { name: 'Open menu' }))
  return { client, user, get, post }
}

it('loads only team models for CC Switch even with personal models in the cache', async () => {
  const { client, user, get } = await openTeamKeyImportMenu()
  client.setQueryData(['user-models', 2, 'personal'], {
    success: true,
    data: ['personal-only'],
  })
  await user.click(screen.getByRole('menuitem', { name: 'CC Switch' }))
  await user.click(
    await screen.findByRole('combobox', { name: 'Primary Model' })
  )
  expect(get.mock.calls.map(([url]) => url)).not.toContain('/api/user/models')
  expect(
    await screen.findByRole('option', { name: 'team-model' })
  ).toBeVisible()
  expect(
    screen.queryByRole('option', { name: 'personal-only' })
  ).not.toBeInTheDocument()
})

it('imports only the team key and its routing group models into AstrLink', async () => {
  const { user, get, post } = await openTeamKeyImportMenu()
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  await user.click(screen.getByRole('menuitem', { name: 'AstrLink' }))
  await waitFor(() => expect(open).toHaveBeenCalledTimes(1))
  expect(post).toHaveBeenCalledExactlyOnceWith('/api/teams/9/keys', {
    action: 'read',
    ids: [51],
  })
  expect(get).toHaveBeenCalledWith('/api/teams/9/models', {
    params: { group: 'studio' },
  })
  expect(get.mock.calls.map(([url]) => url)).not.toContain('/api/user/models')
  const params = new URL(String(open.mock.calls[0][0])).searchParams
  expect(params.get('api_key')).toBe('sk-demo-studio')
  expect(params.get('models')).toBe('team-model')
})

it('shows that a legacy key needs reissue and defaults to owner-only access', async () => {
  const { get } = await consoleFixture('keys')
  const fixtureGet = get.getMockImplementation()
  get.mockImplementation(async (...args) => {
    if (args[0] !== '/api/teams/9/console/keys') return fixtureGet?.(...args)
    return {
      data: {
        success: true,
        data: {
          items: [
            {
              id: 51,
              name: 'Old project key',
              created_at: 1_733_456_789,
              accessed_time: 0,
              enabled: true,
              masked: 'tm_A**********z999',
              routing_group: 'default',
              quota_limit: null,
              used_quota: 0,
              needs_reissue: true,
              can_read: false,
              can_manage: true,
            },
          ],
          page: 1,
          page_size: 10,
          total: 1,
        },
      },
    }
  })
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { success: true } })
  expect(await screen.findByText('Reissue required')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Enable' })).toBeNull()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Reissue API key' }))
  const drawer = within(
    await screen.findByRole('dialog', { name: 'Reissue API key' })
  )
  const reissue = drawer.getByRole('button', { name: 'Reissue API key' })
  await waitFor(() => expect(reissue).toBeEnabled())
  await user.click(reissue)
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      '/api/teams/9/keys',
      expect.objectContaining({
        action: 'update',
        ids: [51],
        allowed_user_ids: [],
      })
    )
  )
})

it('keeps the team navigation in the chooser and after creating a team until a card is selected', async () => {
  const { router, teams, info } = await consoleFixture('keys', 'member')
  const user = userEvent.setup()
  const nav = within(
    screen.getByRole('navigation', { name: 'workspace navigation' })
  )
  const switcher = await nav.findByRole('link', {
    name: 'Switch workspace: Studio',
  })
  expect(switcher.textContent).toBe('Studio')
  expect(nav.getByText('Workspaces')).toBeVisible()
  await user.click(switcher)
  expect(
    await screen.findByRole('heading', { name: 'Workspaces' })
  ).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
  const activeWorkspace = await screen.findByRole('link', {
    name: 'Studio',
    current: true,
  })
  expect(activeWorkspace).toHaveTextContent('Current')
  expect(activeWorkspace).toHaveClass('ring-2', 'ring-ring')
  expect(screen.getByRole('link', { name: 'Personal' })).not.toHaveClass(
    'ring-2'
  )
  expect(router.state.location.pathname).toBe('/teams/9/workspaces')
  expect(nav.getByRole('group', { name: 'Team' })).toHaveTextContent('Wallet')
  expect(nav.queryByRole('group', { name: 'Personal' })).toBeNull()
  expect(await screen.findByRole('link', { name: 'Studio' })).toHaveAttribute(
    'href',
    '/teams/9/overview'
  )
  expect(screen.getByRole('link', { name: 'Personal' })).toHaveAttribute(
    'href',
    '/dashboard/overview'
  )
  const trigger = screen.getByRole('button', { name: 'Create team' })
  await user.click(trigger)
  const editor = await screen.findByRole('form', { name: 'Create team' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(activeWorkspace).toBeVisible()
  expect(editor).toAppearAfter(activeWorkspace)
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  const form = within(editor)
  const name = form.getByRole('textbox', { name: 'Team name' })
  expect(name).toHaveFocus()
  expect(form.getAllByRole('textbox')).toHaveLength(2)
  expect(form.queryByRole('spinbutton')).toBeNull()
  expect(form.queryByRole('switch')).toBeNull()
  await user.type(name, ' New Studio ')
  await user.type(
    form.getByRole('textbox', { name: 'Team description (optional)' }),
    ' New team '
  )
  await user.click(trigger)
  expect(name).toHaveFocus()
  expect(name).toHaveValue(' New Studio ')
  expect(screen.getAllByRole('form', { name: 'Create team' })).toHaveLength(1)
  const created = {
    ...info.team,
    id: 10,
    name: 'New Studio',
    description: 'New team',
    owner_id: 2,
  }
  const request = vi.spyOn(api, 'request').mockImplementation(async () => {
    teams.push({ ...created, role: 'owner' })
    return { data: { success: true, data: created } }
  })
  await user.click(form.getByRole('button', { name: 'Create team' }))
  const newCard = await screen.findByRole('link', { name: 'New Studio' })
  await waitFor(() => expect(editor).not.toBeInTheDocument())
  expect(newCard).toHaveTextContent('New team')
  expect(newCard).toHaveTextContent('Owner')
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await waitFor(() =>
    expect(router.state.location.href).toBe('/teams/9/workspaces')
  )
  await waitFor(() => expect(newCard).toHaveFocus())
  expect(
    nav.getByRole('link', { name: 'Switch workspace: Studio' })
  ).toBeVisible()
  await user.click(newCard)
  await waitFor(() =>
    expect(router.state.location.pathname).toBe('/teams/10/overview')
  )
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({
      url: '/api/teams',
      data: { name: 'New Studio', description: 'New team' },
    })
  )
})

it('opens a direct personal creation link in the grid and returns focus on cancel', async () => {
  const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
  const { router } = await consoleFixture('/workspaces?team=new')
  const user = userEvent.setup()
  const editor = await screen.findByRole('form', { name: 'Create team' })
  const trigger = screen.getByRole('button', {
    name: 'Create team',
    expanded: true,
  })
  const card = editor.closest('[data-slot="card"]')
  expect(trigger).toHaveAttribute('aria-controls', card?.id)
  expect(card).toContainElement(editor)
  expect(scroll.mock.contexts).toContain(card)
  expect(card?.parentElement).toHaveClass(
    'has-[form]:items-start',
    'grid-cols-1',
    '@min-[42rem]/content:grid-cols-2',
    '@min-[64rem]/content:grid-cols-3'
  )
  expect(
    within(editor).getByRole('textbox', { name: 'Team name' })
  ).toHaveFocus()
  expect(
    screen.getByRole('link', { name: 'Personal', current: true })
  ).toBeVisible()
  await user.click(within(editor).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(router.state.location.href).toBe('/workspaces')
  expect(editor).not.toBeInTheDocument()
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

it('rejects a blank team name and bounds both inputs inside the creation card', async () => {
  await consoleFixture('workspaces?team=new')
  const request = vi.spyOn(api, 'request')
  const user = userEvent.setup()
  const form = within(await screen.findByRole('form', { name: 'Create team' }))
  const name = form.getByRole('textbox', { name: 'Team name' })
  const description = form.getByRole('textbox', {
    name: 'Team description (optional)',
  })
  expect(name).toBeRequired()
  expect(description).not.toBeRequired()
  expect(description).toHaveClass('max-h-24', 'overflow-y-auto')
  await user.type(name, '   {Enter}')
  expect(await form.findByRole('alert')).toHaveTextContent(
    'Please enter a name'
  )
  expect(name).toHaveAttribute('aria-invalid', 'true')
  expect(request).not.toHaveBeenCalled()
  await user.clear(name)
  await user.paste('n'.repeat(81))
  expect(name).toHaveValue('n'.repeat(80))
  await user.click(description)
  await user.paste('d'.repeat(513))
  expect(description).toHaveValue('d'.repeat(512))
})

it('locks a pending creation and keeps both fields available for retry after a rejection', async () => {
  await consoleFixture('workspaces?team=new')
  const user = userEvent.setup()
  const form = within(await screen.findByRole('form', { name: 'Create team' }))
  const name = form.getByRole('textbox', { name: 'Team name' })
  const description = form.getByRole('textbox', {
    name: 'Team description (optional)',
  })
  let reject!: (error: Error) => void
  const pending = new Promise<never>((_, fail) => {
    reject = fail
  })
  const request = vi.spyOn(api, 'request').mockReturnValueOnce(pending)
  await user.type(name, 'Draft')
  await user.type(description, 'Keep this')
  await user.click(form.getByRole('button', { name: 'Create team' }))
  const submit = await form.findByRole('button', { name: 'Creating...' })
  expect(submit).toBeDisabled()
  expect(form.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  await user.click(submit)
  expect(request).toHaveBeenCalledTimes(1)
  reject(new Error('Please try again later.'))
  expect(await form.findByRole('button', { name: 'Create team' })).toBeEnabled()
  expect(name).toHaveValue('Draft')
  expect(description).toHaveValue('Keep this')
  await user.type(name, ' amended')
  expect(name).toHaveValue('Draft amended')
})

it('keeps the new team visible in personal workspaces when refresh fails and retries only the list', async () => {
  const { router, get, info, teams } = await consoleFixture('/workspaces')
  const user = userEvent.setup()
  await screen.findByRole('link', { name: 'Studio' })
  const created = { ...info.team, id: 11, name: 'Writers', description: '' }
  const request = vi
    .spyOn(api, 'request')
    .mockResolvedValue({ data: { success: true, data: created } })
  await user.click(screen.getByRole('button', { name: 'Create team' }))
  const name = await screen.findByRole('textbox', { name: 'Team name' })
  get
    .mockRejectedValueOnce(new Error('Offline'))
    .mockRejectedValueOnce(new Error('Still offline'))
  await user.type(name, 'Writers{Enter}')
  const warning = 'Team created, but the workspace list could not be refreshed.'
  expect(await screen.findByText(warning)).toBeVisible()
  expect(screen.queryByRole('form', { name: 'Create team' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Writers' })).toHaveTextContent(
    'No description'
  )
  expect(
    screen.getByRole('link', { name: 'Personal', current: true })
  ).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled()
  )
  expect(screen.getByText(warning)).toBeVisible()
  teams.push(created)
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(screen.getAllByRole('link', { name: 'Writers' })).toHaveLength(1)
  expect(router.state.location.href).toBe('/workspaces')
  expect(request).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      url: '/api/teams',
      method: 'post',
      data: { name: 'Writers', description: '' },
    })
  )
})

it('keeps an unsaved name on a network interruption and removes cached workspaces if access is denied', async () => {
  const { client, get } = await consoleFixture('workspaces?team=new')
  const name = await screen.findByRole('textbox', { name: 'Team name' })
  await userEvent.type(name, 'Draft')
  get.mockRejectedValueOnce(new Error('Offline'))
  await act(async () => {
    await client.refetchQueries({ queryKey: ['teams', 2, ''] })
  })
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load')
  expect(name).toHaveValue('Draft')
  get.mockRejectedValueOnce({ response: { status: 403 } })
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(() =>
    expect(screen.queryByRole('link', { name: 'Studio' })).toBeNull()
  )
  expect(screen.getByRole('alert')).toHaveTextContent('Team access denied')
  expect(screen.getByRole('button', { name: 'Create team' })).toBeDisabled()
  expect(name).not.toBeInTheDocument()
})

it('reopens a blank creation card on Forward and returns focus to the trigger on cancel', async () => {
  const { router } = await consoleFixture('workspaces')
  const user = userEvent.setup()
  const trigger = await screen.findByRole('button', { name: 'Create team' })
  await waitFor(() => expect(trigger).toBeEnabled())
  await user.click(trigger)
  await screen.findByRole('form', { name: 'Create team' })
  await act(async () => router.history.back())
  await waitFor(() => expect(trigger).toHaveFocus())
  await act(async () => router.history.forward())
  const fresh = await screen.findByRole('form', { name: 'Create team' })
  expect(within(fresh).getByRole('textbox', { name: 'Team name' })).toHaveValue(
    ''
  )
  await user.click(within(fresh).getByRole('button', { name: 'Cancel' }))
  await waitFor(() => expect(trigger).toHaveFocus())
})

it('switches to personal only after selecting its card and restores the previous workspace on Back', async () => {
  const { router } = await consoleFixture('keys')
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('link', { name: 'Switch workspace: Studio' })
  )
  await user.click(await screen.findByRole('link', { name: 'Personal' }))
  expect(
    await screen.findByRole('link', { name: 'Switch workspace: Personal' })
  ).toBeVisible()
  await user.click(
    screen.getByRole('link', { name: 'Switch workspace: Personal' })
  )
  expect(router.state.location.pathname).toBe('/workspaces')
  expect(
    screen.getByRole('link', { name: 'Personal', current: true })
  ).toHaveTextContent('Current')
  expect(screen.getByRole('group', { name: 'Personal' })).toBeVisible()
  await act(async () => router.history.back())
  await waitFor(() =>
    expect(router.state.location.pathname).toBe('/dashboard/overview')
  )
  await act(async () => router.history.back())
  expect(
    await screen.findByRole('link', { name: 'Switch workspace: Studio' })
  ).toBeVisible()
  expect(router.state.location.pathname).toBe('/teams/9/workspaces')
})

it('renders the team directory with the original searchable table when permitted', async () => {
  await consoleFixture('members')
  expect(
    await screen.findByRole('heading', { name: 'Team members' })
  ).toBeVisible()
  expect((await screen.findAllByText('staff-example')).length).toBeGreaterThan(
    0
  )
  expect(screen.getByRole('button', { name: 'Copy invite link' })).toBeVisible()
  await userEvent.click(screen.getByRole('button', { name: 'Invite members' }))
  expect(
    within(
      await screen.findByRole('dialog', { name: 'Invite members' })
    ).queryByRole('button', { name: 'Copy invite link' })
  ).toBeNull()
  expect(
    within(
      await screen.findByRole('dialog', { name: 'Invite members' })
    ).getByRole('textbox', { name: 'Username' })
  ).toBeVisible()
})

it.each([
  ['workspaces', 'Create team', 'form', 'Create team', 'Team name', 'Cancel'],
  [
    'members',
    'Edit staff-example',
    'dialog',
    'Edit member',
    'Team nickname',
    'Back',
  ],
])(
  'keeps the %s draft on Stay and returns to the list on Leave',
  async (section, trigger, role, title, label, close) => {
    // Back/forward navigation blockers run on the browser popstate event.
    const previous = { state: window.history.state, url: window.location.href }
    window.history.replaceState(null, '', `/teams/9/${section}`)
    const history = createBrowserHistory()
    onTestFinished(() => {
      history.destroy()
      window.history.replaceState(previous.state, '', previous.url)
    })
    const { router } = await consoleFixture(section, 'owner', 0, true, history)
    const user = userEvent.setup()
    await user.click(
      (await screen.findAllByRole('button', { name: trigger }))[0]
    )
    const editor = await screen.findByRole(role, { name: title })
    const field = within(editor).getByRole('textbox', { name: label })
    await user.type(field, 'Draft')
    await act(async () => router.history.back())
    const prompt = await screen.findByRole('alertdialog', {
      name: 'Unsaved changes',
    })
    await user.click(within(prompt).getByRole('button', { name: 'Stay' }))
    expect(field).toBeVisible()
    expect(field).toHaveValue('Draft')

    await user.click(within(editor).getByRole('button', { name: close }))
    const discard = await screen.findByRole('alertdialog', {
      name: 'Unsaved changes',
    })
    await user.click(within(discard).getByRole('button', { name: 'Leave' }))
    await waitFor(() => expect(editor).not.toBeInTheDocument())
    expect(router.state.location.href).toBe(`/teams/9/${section}`)
  }
)

it('reopens only an editable team member from a direct URL, and Back returns to the directory', async () => {
  const { router } = await consoleFixture('members?member=7')
  const dialog = await screen.findByRole('dialog', { name: 'Edit member' })
  expect(dialog).toHaveAttribute('data-workspace-page', 'true')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Back' }))
  await waitFor(() =>
    expect(router.state.location.href).toBe('/teams/9/members')
  )
  await userEvent.click(
    (await screen.findAllByRole('button', { name: 'Edit staff-example' }))[0]
  )
  await waitFor(() =>
    expect(router.state.location.search).toMatchObject({ member: 7 })
  )
  await act(async () => router.history.back())
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'Edit member' })
    ).not.toBeInTheDocument()
  )
})

it('edits team-local metadata without resubmitting an unchanged allowance', async () => {
  const { client } = await consoleFixture('members')
  const user = userEvent.setup()
  const patch = vi
    .spyOn(api, 'request')
    .mockResolvedValue({ data: { success: true } })
  const openEditor = async () =>
    user.click(
      (await screen.findAllByRole('button', { name: 'Edit staff-example' }))[0]
    )
  await openEditor()
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Edit member' })
  )
  expect(
    dialog.getByRole('spinbutton', { name: /Available allowance/ })
  ).toHaveValue(0)
  await user.type(dialog.getByLabelText('Team nickname'), 'Runner')
  await user.type(dialog.getByLabelText('Remark'), 'Internal')
  await user.click(dialog.getByRole('button', { name: 'Save changes' }))
  await waitFor(() =>
    expect(patch).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/api/teams/9/members/7',
        method: 'patch',
        data: {
          action: 'edit_member',
          edit: {
            generation: 'test-membership',
            revision: 0,
            nickname: 'Runner',
            remark: 'Internal',
          },
        },
      })
    )
  )
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Edit member' })).toBeNull()
  )
  await openEditor()
  const reopened = within(
    await screen.findByRole('dialog', { name: 'Edit member' })
  )
  await user.type(reopened.getByRole('spinbutton'), '5')
  act(() => {
    client.setQueriesData<{ members: Member[] }>(
      { predicate: (q) => q.queryKey.includes('/9/view/members') },
      (old) =>
        old && {
          ...old,
          members: old.members.map((m) => ({
            ...m,
            nickname: 'Latest name',
            revision: 1,
          })),
        }
    )
  })
  expect(await reopened.findByRole('alert')).toHaveTextContent(
    'This member changed.'
  )
  expect(reopened.queryByRole('button', { name: 'Save changes' })).toBeNull()
  await user.click(reopened.getByRole('button', { name: 'Refresh' }))
  const fresh = within(
    await screen.findByRole('dialog', { name: 'Edit member' })
  )
  expect(fresh.getByRole('textbox', { name: 'Team nickname' })).toHaveValue(
    'Latest name'
  )
  expect(fresh.getByRole('spinbutton')).toHaveValue(0)
  expect(fresh.queryByRole('alert')).toBeNull()
})

it('does not reopen an editor when its target becomes an administrator', async () => {
  const { client } = await consoleFixture('members', 'admin', 0, true)
  const user = userEvent.setup()
  await user.click(
    (await screen.findAllByRole('button', { name: 'Edit staff-example' }))[0]
  )
  const editor = within(
    await screen.findByRole('dialog', { name: 'Edit member' })
  )
  act(() => {
    client.setQueriesData<{ members: Member[] }>(
      { predicate: (q) => q.queryKey.includes('/9/view/members') },
      (old) =>
        old && {
          ...old,
          members: old.members.map((m) => ({
            ...m,
            role: 'admin',
            revision: m.revision + 1,
          })),
        }
    )
  })
  await user.click(await editor.findByRole('button', { name: 'Refresh' }))
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Edit member' })).toBeNull()
  )
  expect(
    screen.queryByRole('button', { name: 'Edit staff-example' })
  ).toBeNull()
})

it('drops the old team directory while checking membership in another workspace', async () => {
  const { router, info, get, resolveMembership } =
    await consoleFixture('members')
  await screen.findAllByText('staff-example')
  await act(async () => {
    await router.navigate({
      to: '/teams/$teamId/$section',
      params: { teamId: '10', section: 'members' },
    })
  })
  await waitFor(() =>
    expect(get.mock.calls.map(([path]) => path)).toContain(
      '/api/teams/10/view/overview'
    )
  )
  expect(screen.queryAllByText('staff-example')).toHaveLength(0)
  await act(async () => {
    resolveMembership({
      ...info,
      team: { ...info.team, id: 10 },
      role: 'member',
      can_manage_members: false,
      can_read_all_logs: false,
    })
  })
  expect(await screen.findByText('Team access denied')).toBeVisible()
  expect(
    get.mock.calls.some(([path]) => path === '/api/teams/10/view/members')
  ).toBe(false)
})
it('removes the directory and its navigation when membership rights are narrowed', async () => {
  const { client, info } = await consoleFixture('members')
  await screen.findAllByText('staff-example')
  act(() => {
    client.setQueryData(['teams', 2, '/9/view/overview'], {
      ...info,
      role: 'admin',
      can_manage_members: false,
      can_read_all_logs: false,
    })
  })
  expect(await screen.findByText('Team access denied')).toBeVisible()
  expect(screen.queryAllByText('staff-example')).toHaveLength(0)
  expect(
    within(
      screen.getByRole('navigation', { name: 'workspace navigation' })
    ).queryByText('Team members')
  ).toBeNull()
})

it('keeps a member operation open when the member directory refreshes', async () => {
  const { client } = await consoleFixture('members')
  const user = userEvent.setup()
  await user.click(
    (
      await screen.findAllByRole('button', {
        name: 'Actions for staff-example',
      })
    )[0]
  )
  await user.click(await screen.findByRole('menuitem', { name: 'Promote' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Promote' })
  await act(async () => {
    client.setQueriesData<{
      members: Record<string, unknown>[]
      requests: unknown[]
    }>(
      { predicate: (q) => q.queryKey.includes('/9/view/members') },
      (old) =>
        old && {
          ...old,
          members: [
            ...old.members,
            {
              user_id: 8,
              username: 'new-arrival',
              role: 'member',
              admin_restrictions: 0,
            },
          ],
        }
    )
  })
  await screen.findAllByText('new-arrival')
  expect(dialog).toBeVisible()
  expect(within(dialog).getByText('staff-example')).toBeVisible()
})

it('offers a designated successor acceptance only before the deadline and never dissolution', async () => {
  const { client, info } = await consoleFixture('settings', 'member')
  await screen.findByRole('button', { name: 'Leave team' })
  expect(screen.queryByText('Team ownership')).toBeNull()
  const now = new Date('2026-01-01T10:00:00Z')
  vi.useFakeTimers()
  try {
    vi.setSystemTime(now)
    await act(async () => {
      client.setQueryData(['teams', 2, '/9/view/overview'], {
        ...info,
        team: {
          ...info.team,
          next_owner_id: 2,
          transfer_until: now.getTime() / 1000 + 5,
        },
      })
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(
      screen.getByRole('button', { name: 'Accept ownership' })
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Dissolve team' })).toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(
      screen.queryByRole('button', { name: 'Accept ownership' })
    ).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

it('confirms the team name and wallet transfer with the owner password in one dialog', async () => {
  const { get, router } = await consoleFixture('settings', 'owner', 123_456)
  let dissolved = false
  let reloadedClosedTeam = false
  const fixtureGet = get.getMockImplementation()
  get.mockImplementation(async (...args) => {
    if (dissolved && args[0] === '/api/teams/9/view/overview') {
      reloadedClosedTeam = true
      throw new Error('Team access denied')
    }
    if (dissolved && args[0] === '/api/teams') {
      return { data: { success: true, data: { teams: [], invites: [] } } }
    }
    return fixtureGet?.(...args)
  })
  const user = userEvent.setup()
  const verify = vi.spyOn(api, 'post').mockResolvedValue({
    data: {
      success: true,
      data: {
        scope: 'team.operation',
        method: 'password',
        proof_token: 'dissolve-proof',
        expires_at: Math.floor(Date.now() / 1000) + 120,
      },
    },
  })
  const execute = vi.spyOn(api, 'request').mockImplementation(async () => {
    dissolved = true
    return { data: { success: true, data: null } }
  })
  const ownership = (
    await screen.findByText('Team ownership')
  ).closest<HTMLElement>('[data-slot="card"]')
  if (!ownership) throw new Error('Missing ownership card')
  expect(
    within(ownership).getByRole('combobox', { name: 'New owner' })
  ).toBeVisible()
  await user.click(
    within(ownership).getByRole('button', { name: 'Dissolve team' })
  )
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Dissolve team' })
  )
  expect(dialog.getByText('Transfer to your personal wallet')).toBeVisible()
  expect(dialog.getByText('Studio')).toBeVisible()
  expect(dialog.queryByRole('tab', { name: 'Password' })).toBeNull()
  const name = dialog.getByRole('textbox', {
    name: 'Type the full team name to confirm',
  })
  const password = await dialog.findByLabelText('Owner’s account password')
  const confirm = dialog.getByRole('button', {
    name: 'Transfer balance and dissolve team',
  })
  await user.type(name, 'studio')
  await user.type(password, 'fixture-password{Enter}')
  expect(confirm).toBeDisabled()
  expect(verify).not.toHaveBeenCalled()
  expect(execute).not.toHaveBeenCalled()
  await user.clear(name)
  await user.type(name, 'Studio')
  await user.click(confirm)
  const details = {
    team_id: 9,
    action: 'dissolve',
    confirmed_name: 'Studio',
    confirmed_balance: 123_456,
  }
  expect(verify).toHaveBeenCalledWith(
    '/api/verify',
    {
      scope: 'team.operation',
      method: 'password',
      password: 'fixture-password',
      context: details,
    },
    expect.anything()
  )
  await waitFor(() =>
    expect(router.state.location.pathname).toBe('/workspaces')
  )
  expect(reloadedClosedTeam).toBe(false)
  expect(execute).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      url: '/api/teams/9/owner-actions',
      headers: { 'X-Security-Proof': 'dissolve-proof' },
      data: details,
    })
  )
})

it.each([false, true])(
  'scrubs incoming invitations without switching the current workspace (team chooser: %s)',
  async (inTeam) => {
    const { router } = await consoleFixture('keys', 'member')
    const route = inTeam
      ? {
          to: '/teams/$teamId/$section' as const,
          params: { teamId: '9', section: 'workspaces' },
        }
      : { to: '/workspaces' as const }
    await act(async () => {
      await router.navigate(route)
    })
    expect(await screen.findByRole('link', { name: 'Studio' })).toBeVisible()
    const token = `v2.${'1'.repeat(64)}.${'a'.repeat(64)}`
    await act(async () => {
      await router.navigate({ ...route, hash: `join=${token}` })
    })
    const join = await screen.findByRole('button', { name: 'Request to join' })
    await waitFor(() => expect(router.state.location.hash).toBe(''))
    expect(router.state.location.pathname).toBe(
      inTeam ? '/teams/9/workspaces' : '/workspaces'
    )
    const submit = vi
      .spyOn(api, 'request')
      .mockResolvedValue({ data: { success: true, data: null } })
    await userEvent.click(join)
    await waitFor(() =>
      expect(submit).toHaveBeenCalledWith(
        expect.objectContaining({ url: '/api/teams/join', data: { token } })
      )
    )
  }
)
