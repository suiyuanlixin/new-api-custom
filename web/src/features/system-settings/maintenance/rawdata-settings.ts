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
import { z } from 'zod'

export const rawdataDefaults = {
  enabled: false,
  groups: [] as string[],
  models: [] as string[],
  excluded_user_ids: [] as number[],
  max_body_mb: 64,
  storage_format: 'jsonl' as 'json' | 'jsonl',
  max_file_mb: 100,
}

export const rawdataSchema = z
  .object({
    enabled: z.boolean(),
    groups: z.array(z.string().trim().min(1).max(256)).max(4096),
    models: z.array(z.string().trim().min(1).max(256)).max(4096),
    excluded_user_ids: z.array(z.number().int().positive()),
    max_body_mb: z.number().int().min(1).max(1024),
    storage_format: z.enum(['json', 'jsonl']),
    max_file_mb: z.number().int().min(1).max(1024),
  })
  .superRefine((value, ctx) => {
    if (!value.enabled) return
    for (const field of ['groups', 'models'] as const) {
      if (value[field].length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message:
            'Select at least one group and one model for Rawdata logging',
        })
      }
    }
  })

export type RawdataSettings = z.infer<typeof rawdataSchema>

export function parseRawdataSettings(value: string): RawdataSettings | null {
  try {
    const stored: unknown = JSON.parse(value)
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
      return null
    }
    const parsed = rawdataSchema.safeParse({
      storage_format: 'json',
      max_file_mb: 100,
      ...stored,
    })
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
