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
// Never put a usable invitation in a sign-in redirect query or send it to an identity provider.
const pendingKey = 'team-invite-after-login'
const invitationPattern =
  /^(?:[A-Za-z0-9_-]{43}|v2\.[a-f0-9]{64}\.[a-f0-9]{64})$/
export function invitationInFragment(hash: string) {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get('join')
  return value && invitationPattern.test(value) ? value : null
}
function rememberTeamInvitation(token: string) {
  try {
    sessionStorage.setItem(
      pendingKey,
      JSON.stringify({ token, until: Date.now() + 10 * 60_000 })
    )
  } catch {
    /* Without storage the original link can be reopened after signing in. */
  }
}
export function takeTeamInvitation() {
  try {
    const raw = sessionStorage.getItem(pendingKey)
    sessionStorage.removeItem(pendingKey)
    if (!raw) return null
    const { token, until } = JSON.parse(raw)
    return typeof token === 'string' &&
      invitationPattern.test(token) &&
      until > Date.now()
      ? token
      : null
  } catch {
    return null
  }
}

export function teamSignInDestination(
  pathname: string,
  href: string,
  hash: string
) {
  const path = pathname.replace(/\/$/, '')
  if (path !== '/workspaces' && !/^\/teams\/[1-9]\d*\/workspaces$/.test(path)) {
    return href
  }
  const token = invitationInFragment(hash)
  if (token) rememberTeamInvitation(token)
  return path
}
