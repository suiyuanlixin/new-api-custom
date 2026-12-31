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
import z from 'zod'

import { ROLE } from '@/lib/roles'

export const modelWorkspaceSearch = z.object({
  panel: z
    .enum([
      'create-model',
      'update-model',
      'price-model',
      'description',
      'price-sync',
      'missing-models',
      'sync-wizard',
      'prefill-groups',
      'model-square-order',
      'create-vendor',
      'update-vendor',
      'create-deployment',
      'deployment-details',
      'deployment-config',
      'deployment-logs',
    ])
    .optional(),
  record: z.union([z.number().int().positive(), z.string().min(1)]).optional(),
})

export type ModelWorkspace = z.infer<typeof modelWorkspaceSearch>
export type ModelPanel = NonNullable<ModelWorkspace['panel']>

export function modelWorkspaceAllowed(
  section: string,
  { panel, record }: ModelWorkspace,
  role: number
) {
  if (role < ROLE.ADMIN) return false
  if (!panel) return record == null
  if (section === 'vendors') {
    return (
      (panel === 'create-vendor' && record == null) ||
      (panel === 'update-vendor' && typeof record === 'number')
    )
  }
  if (section === 'deployments') {
    if (panel === 'create-deployment') return record == null
    return (
      (panel === 'deployment-details' ||
        panel === 'deployment-config' ||
        panel === 'deployment-logs') &&
      record != null &&
      /^[a-zA-Z0-9_-]+$/.test(String(record))
    )
  }
  if (section !== 'metadata') return false
  const named =
    typeof record === 'string' &&
    record.startsWith('name:') &&
    record.length > 5
  switch (panel) {
    case 'price-sync':
    case 'model-square-order':
      return role === ROLE.SUPER_ADMIN && record == null
    case 'price-model':
      return role === ROLE.SUPER_ADMIN && (typeof record === 'number' || named)
    case 'description':
    case 'update-model':
      return typeof record === 'number' || named
    case 'create-model':
      return record == null || named
    case 'prefill-groups':
      return record == null || record === 'new' || typeof record === 'number'
    case 'missing-models':
    case 'sync-wizard':
      return record == null
    default:
      return false
  }
}
