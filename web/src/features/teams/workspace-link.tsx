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
import { Link } from '@tanstack/react-router'

import { useTeamWorkspace } from './workspace'

type Destination =
  | '/keys'
  | '/wallet'
  | '/playground'
  | '/channels'
  | '/usage-logs'
  | '/pricing'
const sections: Partial<Record<Destination, string>> = {
  '/keys': 'keys',
  '/wallet': 'wallet',
  '/playground': 'playground',
  '/usage-logs': 'logs',
}
export function WorkspaceLink({
  to,
  ...props
}: Omit<React.ComponentPropsWithRef<'a'>, 'href'> & { to: Destination }) {
  const team = useTeamWorkspace()
  const section = sections[to]
  return team && section ? (
    <Link
      {...props}
      to='/teams/$teamId/$section'
      params={{ teamId: String(team.team.id), section }}
    />
  ) : (
    <Link {...props} to={to} />
  )
}
