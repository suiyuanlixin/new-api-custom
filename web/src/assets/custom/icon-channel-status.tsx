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
import { createLucideIcon } from 'lucide-react'

// Connected endpoints and a heartbeat share the sidebar's 24px outline style.
export const ChannelStatusIcon = createLucideIcon('ChannelStatus', [
  [
    'rect',
    { x: '2', y: '9', width: '4', height: '6', rx: '1.5', key: 'input' },
  ],
  [
    'rect',
    { x: '18', y: '9', width: '4', height: '6', rx: '1.5', key: 'output' },
  ],
  ['path', { d: 'M6 12h2l2-5 4 10 2-5h2', key: 'pulse' }],
])
