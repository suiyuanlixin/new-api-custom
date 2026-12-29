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
import { afterEach, expect, it, vi } from 'vitest'

import { teamSignInDestination, takeTeamInvitation } from '../join-link'

afterEach(() => {
  sessionStorage.clear()
  vi.useRealTimers()
})
it.each(['A'.repeat(43), `v2.${'a'.repeat(64)}.${'1'.repeat(64)}`])(
  'keeps the invitation out of the sign-in URL and consumes it only once',
  (token) => {
    const hash = `#join=${token}`
    for (const path of ['/workspaces', '/teams/9/workspaces']) {
      expect(teamSignInDestination(`${path}/`, `${path}/${hash}`, hash)).toBe(
        path
      )
      expect(takeTeamInvitation()).toBe(token)
      expect(takeTeamInvitation()).toBeNull()
    }
    expect(teamSignInDestination('/wallet', '/wallet?q=1', '')).toBe(
      '/wallet?q=1'
    )
  }
)
it('discards expired or malformed invitations', () => {
  vi.useFakeTimers()
  const token = 'B'.repeat(43)
  teamSignInDestination('/workspaces/', '/workspaces/', `join=${token}`)
  vi.advanceTimersByTime(600_001)
  expect(takeTeamInvitation()).toBeNull()
  teamSignInDestination('/workspaces', '/workspaces', '#join=incomplete')
  expect(takeTeamInvitation()).toBeNull()
})
