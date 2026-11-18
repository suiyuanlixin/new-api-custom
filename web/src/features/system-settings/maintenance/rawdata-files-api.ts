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
import { isAxiosError } from 'axios'

import { api } from '@/lib/api'
import {
  createServerError,
  requireServerSuccess,
} from '@/lib/server-error-message'

export type RawdataFile = {
  id: string
  name: string
  model: string
  size: number
  created_at: string
}

export type RawdataFilePage = {
  items: RawdataFile[]
  models: string[]
  total: number
  total_size: number
}

export type RawdataDeleteResult = {
  deleted: string[]
  missing: string[]
  failed: string[]
}

export async function listRawdataFiles(
  date: string,
  model: string,
  page: number,
  size: number
) {
  const res = await api.get<{ success: boolean; data: RawdataFilePage }>(
    '/api/option/rawdata/files',
    { params: { date, model, p: page, page_size: size } }
  )
  return requireServerSuccess(res.data).data
}

export async function deleteRawdataFiles(ids: string[]) {
  const res = await api.delete<{ success: boolean; data: RawdataDeleteResult }>(
    '/api/option/rawdata/files',
    { data: { ids } }
  )
  return requireServerSuccess(res.data).data
}

export async function downloadRawdataFile(file: RawdataFile) {
  try {
    const res = await api.get<Blob>('/api/option/rawdata/file', {
      params: { id: file.id },
      responseType: 'blob',
      disableDuplicate: true,
    })
    const url = URL.createObjectURL(res.data)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.append(link)
    try {
      link.click()
    } finally {
      link.remove()
      URL.revokeObjectURL(url)
    }
  } catch (error) {
    // Error bodies also arrive as blobs. Preserve the server's translated
    // error instead of downloading an error response as a recording.
    if (
      isAxiosError<Blob>(error) &&
      error.response?.data instanceof Blob &&
      error.response.data.size < 65536
    ) {
      const text = await error.response.data.text()
      let payload: unknown
      try {
        payload = JSON.parse(text)
      } catch {
        throw error
      }
      throw createServerError(payload)
    }
    throw error
  }
}
