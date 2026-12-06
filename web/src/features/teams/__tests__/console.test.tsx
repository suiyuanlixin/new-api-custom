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
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from '@tanstack/react-router'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { it, expect, vi } from 'vitest'

import { useSidebarView } from '@/hooks/use-sidebar-view'
import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import type { TeamOverview } from '../api'
import { TeamConsole } from '../console'
import { WorkspaceSwitcher } from '../workspaces'

async function consoleFixture(
  section: string,
  role: TeamOverview['role'] = 'owner'
) {
  const status = {
    team_workspaces_enabled: true,
    SidebarModulesAdmin: JSON.stringify({
      chat: { playground: false },
      console: { audit: false },
    }),
  }
  const info: TeamOverview = {
    team: {
      id: 9,
      name: 'Studio',
      description: 'Team description',
      role,
      owner_id: 1,
      timezone: 'UTC',
      pricing_group: 'Default',
      balance: 0,
      reserved: 0,
      member_keys: false,
      next_owner_id: 0,
      link_expiry: 0,
      daily_limit: null,
      monthly_limit: null,
    },
    role,
    can_manage_members: role === 'owner',
    can_read_all_logs: role === 'owner',
    groups: {},
    auto_groups: [],
    request_count: 7,
    used_quota: 0,
    day_spent: 0,
    month_spent: 0,
    relay_enabled: false,
  }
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
        data = { teams: [info.team], invites: [] }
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
        data = {}
        break
      default:
        throw new Error(`Unexpected: ${url}`)
    }
    return { data: { success: true, data } }
  })
  function Page() {
    const { teamId, section: active } = teamRoute.useParams()
    const { navGroups } = useSidebarView()
    return (
      <>
        <nav aria-label='workspace navigation'>
          <WorkspaceSwitcher />
          {navGroups.map((g) => (
            <div key={g.id} aria-label={g.title} role='group'>
              {g.items.map((i) => (
                <span key={i.url}>{i.title}</span>
              ))}
            </div>
          ))}
        </nav>
        <TeamConsole id={Number(teamId)} section={active} />
      </>
    )
  }
  const root = createRootRoute()
  const auth = createRoute({ getParentRoute: () => root, id: '_authenticated' })
  const teamRoute = createRoute({
    getParentRoute: () => auth,
    path: 'teams/$teamId/$section',
    component: Page,
  })
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([teamRoute])]),
    history: createMemoryHistory({ initialEntries: [`/teams/9/${section}`] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return { client, get, info, router, resolveMembership }
}
it('uses the original overview and team data; keeps General, Team and Admin separate', async () => {
  const { get } = await consoleFixture('overview')
  expect(await screen.findByText('Usage at a glance')).toBeVisible()
  expect(await screen.findByText('7', { exact: true })).toBeInTheDocument()
  const nav = screen.getByRole('navigation', { name: 'workspace navigation' })
  expect(within(nav).getByRole('group', { name: 'General' })).toHaveTextContent(
    'API Keys'
  )
  expect(within(nav).getByRole('group', { name: 'Team' })).toHaveTextContent(
    'Wallet'
  )
  expect(within(nav).getByRole('group', { name: 'Admin' })).toHaveTextContent(
    'Team members'
  )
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
it('opens the workspace chooser and creates with only a name and description', async () => {
  await consoleFixture('keys', 'member')
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', { name: 'Switch workspace' })
  )
  const chooser = await screen.findByRole('dialog', {
    name: 'Switch workspace',
  })
  expect(await within(chooser).findByText('Studio')).toBeVisible()
  expect(within(chooser).getByText('Personal')).toBeVisible()
  await user.click(within(chooser).getByRole('button', { name: 'Create team' }))
  const form = await screen.findByRole('dialog', { name: 'Create team' })
  expect(within(form).getAllByRole('textbox')).toHaveLength(2)
  expect(within(form).queryByRole('switch')).toBeNull()
  expect(within(form).queryByRole('spinbutton')).toBeNull()
  expect(within(form).getByLabelText('Team name')).toBeRequired()
})

it('renders the team directory with the original searchable table when permitted', async () => {
  await consoleFixture('members')
  expect(
    await screen.findByRole('heading', { name: 'Team members' })
  ).toBeVisible()
  expect((await screen.findAllByText('staff-example')).length).toBeGreaterThan(
    0
  )
  await userEvent.click(screen.getByRole('button', { name: 'Invite members' }))
  expect(
    within(
      await screen.findByRole('dialog', { name: 'Invite members' })
    ).getByRole('textbox', { name: 'Username' })
  ).toBeVisible()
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
