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

import { copyToClipboard } from '../copy-to-clipboard'

afterEach(() => vi.unstubAllGlobals())

it('starts a clipboard write during the click, before an authorized value is available', async () => {
  const write = vi.fn(
    async ([item]: { entries: Record<string, Promise<Blob>> }[]) => {
      await item.entries['text/plain']
    }
  )
  vi.stubGlobal(
    'ClipboardItem',
    class {
      constructor(readonly entries: Record<string, Promise<Blob>>) {}
    }
  )
  vi.stubGlobal('navigator', { clipboard: { write } })
  let resolve!: (text: string) => void
  const value = new Promise<string>((done) => {
    resolve = done
  })
  const result = copyToClipboard(value)
  expect(write).toHaveBeenCalledTimes(1)
  resolve('authorized clipboard text')
  expect(await result).toBe(true)
})

it('falls back to writeText without copying anything when fetching the value is denied', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('ClipboardItem', undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const error = new Error('Access denied')
  await expect(copyToClipboard(Promise.reject(error))).rejects.toBe(error)
  expect(writeText).not.toHaveBeenCalled()
  expect(
    await copyToClipboard(Promise.resolve('authorized clipboard text'))
  ).toBe(true)
  expect(writeText).toHaveBeenCalledWith('authorized clipboard text')
})
