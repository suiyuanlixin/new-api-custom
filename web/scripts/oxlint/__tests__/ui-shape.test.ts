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
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { expect, it } from 'vitest'

it('rejects local corners on shared controls, including aliases, without targeting their contents', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
  const dir = mkdtempSync(join(tmpdir(), 'new-api-shape-'))
  const fixture = join(dir, 'shape.tsx')
  try {
    writeFileSync(
      fixture,
      [
        'import { Button as Action } from "@/components/ui/button"',
        'import { Badge } from "@/components/ui/badge"',
        'export const page = <>',
        '<Action className="h-8 md:rounded-full" />',
        '<Badge className={cn(active && `rounded-lg ${tone}`)} />',
        '<Action style={{ borderTopLeftRadius: 16 }} />',
        '<Action className="data-[active=true]:rounded-md" />',
        '<Action shape="entry" className="after:rounded-full [&_img]:rounded-full" />',
        '<div className="rounded-control" />',
        '<Badge className="rounded-full" />',
        '<Action className="rounded" />',
        '</>',
      ].join('\n')
    )
    const result = spawnSync(
      process.execPath,
      [
        join(root, 'node_modules/oxlint/bin/oxlint'),
        '-c',
        '.oxlintrc.json',
        '--format',
        'json',
        fixture,
      ],
      { cwd: root, encoding: 'utf8' }
    )
    expect(result.error).toBeUndefined()
    expect(result.status, result.stderr).toBe(1)
    const errors = JSON.parse(result.stdout).diagnostics.filter(
      (d: { code: string }) => d.code.includes('component-shape')
    )
    expect(
      errors
        .map(
          (d: { labels: { span: { line: number } }[] }) => d.labels[0].span.line
        )
        .sort()
    ).toEqual([4, 5, 6, 7])
  } finally {
    unlinkSync(fixture)
    rmdirSync(dir)
  }
})
